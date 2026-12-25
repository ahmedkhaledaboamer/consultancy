import type { EInvoiceStatus, LineKind } from '@/features/billing/types'
import type { EInvoice, EInvoiceCounts, EInvoiceItem, EInvoiceLine, EInvoiceSide, MissingDetail } from '@/features/einvoicing/types'
import type { LocalizedText } from '@/lib/types'
import { matterRef, person } from './access'
import { clientOfMatter, isIssued, taxDate, toTotals } from './billing'
import { db } from './db'
import { addDays, today } from './db/clock'
import { toMoney } from './db/money'
import type { DbAddress, DbUser } from './db/types'
import type { DbBuyer, DbCreditNote, DbInvoice, DbLine } from './db/types-work'
import { statusOf } from './e-invoice-status'
import { can } from './http'
import { buyerOf, firmAddress, subdivisionOf } from './parties'

// E-invoices of the firm. Nothing here talks to a provider or to the tax authority: people record what they
// sent on the provider's own pages and what came back.

/** An issued invoice, or a credit note with the invoice it corrects. */
export type Paper = { kind: 'invoice'; row: DbInvoice; invoice: DbInvoice } | { kind: 'credit_note'; row: DbCreditNote; invoice: DbInvoice }

const ofInvoice = (invoice: DbInvoice): Paper => ({ kind: 'invoice', row: invoice, invoice })
const ofNote = (note: DbCreditNote): Paper => ({ kind: 'credit_note', row: note, invoice: db.invoices.find((i) => i.id === note.invoice_id)! })

export const allPapers = (): Paper[] => [...db.invoices.filter(isIssued).map(ofInvoice), ...db.creditNotes.map(ofNote)]
export const findPaper = (id: unknown): Paper | undefined => allPapers().find((paper) => paper.row.id === id)

const isOpen = (status: EInvoiceStatus) => status === 'not_sent' || status === 'rejected'

/** Counted from the day of supply. For a credit note from the day of the change it is about. */
const sendBy = (paper: Paper) => addDays(paper.kind === 'invoice' ? taxDate(paper.row) : paper.row.occurred_on, db.eInvoicing.send_within_days)

export function toEInvoiceItem(paper: Paper): EInvoiceItem {
  const { kind, row, invoice } = paper
  const status = statusOf(row.e_invoice!)
  const client = clientOfMatter(invoice.matter_id)
  const last = row.e_invoice!.attempts.at(-1)
  const send_by = isOpen(status) ? sendBy(paper) : null
  return {
    id: row.id, kind, client: { id: client.id, name: row.buyer?.name ?? client.name }, issued_on: row.issued_on, total: toMoney(row.total), status,
    exemption: row.e_invoice!.exempt, send_by, late: send_by !== null && send_by < today(), sent_on: last?.sent_on ?? null, reference: last?.reference ?? null,
  }
}

export function countPapers(): EInvoiceCounts {
  const items = allPapers().map(toEInvoiceItem)
  const count = (status: EInvoiceStatus) => items.filter((i) => i.status === status).length
  return { not_sent: count('not_sent'), late: items.filter((i) => i.late).length, pending: count('pending'), rejected: count('rejected') }
}

// ---------------------------------------------------------------------------------------------
// What is sent

const SERVICES: LocalizedText = { en: 'Legal consultancy services', ar: 'خدمات استشارات قانونية' }
const COSTS: LocalizedText = { en: 'Expenses charged on', ar: 'مصروفات مُحمَّلة على العميل' }

/** General words only. The work itself is between the firm and the client, and the provider and the authority read this. */
const WORDS: Record<LineKind, { item: LocalizedText; description: LocalizedText }> = {
  time: { item: SERVICES, description: { en: 'Professional services by the hour', ar: 'خدمات مهنية محتسبة بالساعة' } },
  fixed: { item: SERVICES, description: { en: 'Agreed fee', ar: 'أتعاب متفق عليها' } },
  milestone: { item: SERVICES, description: { en: 'Stage payment of the agreed fee', ar: 'دفعة مرحلية من الأتعاب المتفق عليها' } },
  retainer: { item: SERVICES, description: { en: 'Monthly retainer', ar: 'أتعاب شهرية' } },
  other: { item: SERVICES, description: { en: 'Professional services', ar: 'خدمات مهنية' } },
  expense: { item: COSTS, description: { en: 'Expenses paid for the client', ar: 'مصروفات مدفوعة لصالح العميل' } },
}

/** A line of a credit note has the kind of the line it corrects. */
const kindOf = ({ kind, invoice }: Paper, line: DbLine) =>
  kind === 'invoice' ? line.kind : (invoice.lines.find((l) => l.id === line.source_id)?.kind ?? 'other')

const toSentLine = (paper: Paper, line: DbLine): EInvoiceLine => ({
  id: line.id, ...WORDS[kindOf(paper, line)], quantity: line.quantity, unit: line.kind === 'time' ? 'hour' : 'one', unit_price: toMoney(line.unit_price),
  discount: toMoney(line.discount), net: toMoney(line.net), tax_category: line.tax_category, tax_rate: toMoney(line.tax_rate), vat: toMoney(line.vat),
  total: toMoney(line.net + line.vat),
})

/** The scheme of UAE numbers on the network, and the two addresses for a buyer who has none. */
const SCHEME = '0235'
const NOT_ON_NETWORK = '9900000098'
const ABROAD = '9900000099'

const toSide = (address: DbAddress, name: LocalizedText, trn: string | null, participant: string): EInvoiceSide => ({
  name, electronic_address: `${SCHEME}:${participant}`, trn, address: address.address, city: address.city, subdivision: subdivisionOf(address), country: address.country,
})

/** Until it is on its way, everything is shown as it is now, so a correction counts at once. */
export function sidesOf(paper: Paper) {
  const settled = !isOpen(statusOf(paper.row.e_invoice!))
  const { firm, buyer, e_invoice } = paper.row
  return {
    firm: settled && firm ? firm : db.firm,
    buyer: settled && buyer ? buyer : buyerOf(clientOfMatter(paper.invoice.matter_id)),
    via: (settled && e_invoice!.attempts.at(-1)) || db.eInvoicing,
  }
}

export function missingDetails(paper: Paper): MissingDetail[] {
  const { firm, buyer } = sidesOf(paper)
  const check = (side: MissingDetail['side'], address: DbAddress) =>
    ([['address', address.address], ['city', address.city], ['subdivision', subdivisionOf(address)]] as const)
      .filter(([, value]) => !value.en && !value.ar)
      .map(([field]) => ({ side, field }))
  return [...check('seller', firmAddress(firm)), ...check('buyer', buyer)]
}

function marksOf({ invoice }: Paper, buyer: DbBuyer): EInvoice['marks'] {
  return [
    ...(buyer.free_zone ? ['free_zone' as const] : []),
    ...(invoice.lines.some((l) => l.kind === 'retainer' || l.kind === 'milestone') ? ['continuous_supply' as const] : []),
    ...(buyer.country === 'AE' ? [] : ['export' as const]),
  ]
}

/** A credit note can only refer to an invoice that has been accepted. */
export const invoiceAccepted = ({ kind, invoice }: Paper) => kind === 'invoice' || statusOf(invoice.e_invoice!) === 'accepted'

/** An accepted invoice whose credit note has been sent stays accepted. */
export const hasSentNote = (paper: Paper) =>
  paper.kind === 'invoice' && db.creditNotes.some((n) => n.invoice_id === paper.row.id && n.e_invoice.attempts.length > 0)

export function toEInvoice(user: DbUser, paper: Paper): EInvoice {
  const { kind, row, invoice } = paper
  const { firm, buyer, via } = sidesOf(paper)
  const item = toEInvoiceItem(paper)
  const missing = missingDetails(paper)
  const manage = can(user, 'billing.manage')
  return {
    ...item,
    matter: matterRef(user, invoice.matter_id),
    supply_date: kind === 'invoice' ? row.supply_date : null,
    due_on: kind === 'invoice' ? row.due_on : null,
    payment_means: invoice.payment_means,
    corrects: kind === 'credit_note'
      ? { invoice_id: invoice.id, issued_on: invoice.issued_on, kind: row.kind, occurred_on: row.occurred_on, accepted: invoiceAccepted(paper) }
      : null,
    marks: marksOf(paper, buyer),
    provider: via.provider,
    seller: { ...toSide(firmAddress(firm), firm.name, firm.trn, via.participant_id), licence: firm.licence, placeholder: firm.placeholder },
    buyer: {
      ...toSide(buyer, buyer.name, buyer.trn, buyer.country !== 'AE' ? ABROAD : (buyer.participant_id ?? NOT_ON_NETWORK)),
      on_network: buyer.country === 'AE' && buyer.participant_id !== null,
    },
    lines: row.lines.map((l) => toSentLine(paper, l)),
    totals: toTotals(row.lines),
    missing,
    attempts: row.e_invoice!.attempts
      .map(({ sent_on, reference, by, at, answer }) => ({
        sent_on, reference, by: person(by), at,
        answer: answer && { outcome: answer.outcome, answered_on: answer.on, reason: answer.reason, by: person(answer.by), at: answer.at },
      }))
      .toReversed(),
    can: {
      send: manage && isOpen(item.status) && missing.length === 0 && invoiceAccepted(paper),
      answer: manage && row.e_invoice!.attempts.length > 0 && !hasSentNote(paper),
    },
  }
}
