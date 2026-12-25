import {
  DISCOUNT_TYPES, LINE_KINDS, type BillableItem, type CreditNote, type CreditNoteItem, type Expense, type Invoice, type InvoiceItem,
  type InvoiceLine, type InvoiceStatus, type Payment, type Quotation, type QuotationItem, type QuotationStatus, type Totals,
} from '@/features/billing/types'
import type { LocalizedText } from '@/lib/types'
import { canSeeMatter, matterRef, person, typed } from './access'
import { db } from './db'
import { addDays, daysBetween, today } from './db/clock'
import { parseHundredths, sum, toMoney } from './db/money'
import type { DbMatter, DbUser } from './db/types'
import type { DbCreditNote, DbExpense, DbInvoice, DbLine, DbQuotation } from './db/types-work'
import { invoiceEStatus, statusOf } from './e-invoice-status'
import { can, INVALID, isOneOf, REQUIRED, text } from './http'
import { discountOf, grossOf, makeLine, sumLines, toDuration, type LineDraft } from './lines'
import { toFirm, toParty } from './parties'
import { rateOn } from './tax-rates'
import { entryValue, invoiceWith } from './time'

type Errors = Record<string, LocalizedText>
type Body = Record<string, unknown>

export const findMatter = (id: unknown) => db.matters.find((m) => m.id === id)
export const clientOfMatter = (matterId: string) => db.clients.find((c) => c.id === findMatter(matterId)!.client_id)!
const canName = (user: DbUser, matterId: string) => canSeeMatter(user, findMatter(matterId)!)

// ---------------------------------------------------------------------------------------------
// Invoice figures. Every screen, the dashboard and the client pages use these and nothing else.

export const isIssued = (i: DbInvoice) => !i.draft && !i.cancelled
/** For VAT a supply is never later than its invoice. */
export const taxDate = (i: DbInvoice) => (i.supply_date < i.issued_on ? i.supply_date : i.issued_on)
export const paidOn = (i: DbInvoice) => sum(i.payments.map((p) => p.amount))
export const creditNotesOf = (i: DbInvoice) => db.creditNotes.filter((note) => note.invoice_id === i.id)
export const creditedOn = (i: DbInvoice) => sum(creditNotesOf(i).map((note) => note.total))

/** What the client still owes. Never below zero: see owedToClient. */
export const invoiceBalance = (i: DbInvoice) => (isIssued(i) ? Math.max(0, i.total - paidOn(i) - creditedOn(i)) : 0)
export const owedToClient = (i: DbInvoice) => (isIssued(i) ? Math.max(0, paidOn(i) + creditedOn(i) - i.total) : 0)

export function invoiceStatus(i: DbInvoice): InvoiceStatus {
  if (i.cancelled) return 'cancelled'
  if (i.draft) return 'draft'
  if (invoiceBalance(i) === 0) return paidOn(i) > 0 ? 'paid' : 'credited'
  if (i.due_on < today()) return 'overdue'
  return paidOn(i) > 0 ? 'partially_paid' : 'issued'
}
export const isOverdue = (i: DbInvoice) => invoiceStatus(i) === 'overdue'

/** Income before VAT for a period: what was invoiced, less what was credited. */
export function billedBetween(from: string, to: string): number {
  const within = (row: { issued_on: string }) => row.issued_on >= from && row.issued_on <= to
  return sum(db.invoices.filter((i) => isIssued(i) && within(i)).map((i) => i.net)) - sum(db.creditNotes.filter(within).map((n) => n.net))
}

// ---------------------------------------------------------------------------------------------
// What may go on an invoice

/** A retainer can be billed for this month and the two before it. */
const RETAINER_MONTHS = 3

/** The part of an agreed amount that no invoice, draft or issued, has used yet. */
function usedOf(kind: DbLine['kind'], sourceId: string, except?: string): number {
  return sum(
    db.invoices
      .filter((i) => !i.cancelled && i.id !== except)
      .flatMap((i) => i.lines.filter((l) => l.kind === kind && l.source_id === sourceId))
      .map((l) => l.net + l.discount),
  )
}

const MONTHS = (month: string): LocalizedText => {
  const name = (language: string) =>
    new Intl.DateTimeFormat(`${language}-AE-u-nu-latn-ca-gregory`, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`))
  return { en: name('en'), ar: name('ar') }
}

/** Approved unbilled time, expenses and agreed fees that are still free. `except` is the draft being edited. */
export function billableItems(matter: DbMatter, except?: string): BillableItem[] {
  const time = db.timeEntries
    .filter((e) => e.matter_id === matter.id && e.billable && e.status === 'approved' && !invoiceWith('time', e.id, except))
    .toSorted((a, b) => a.worked_on.localeCompare(b.worked_on))
    .map((e): BillableItem => ({
      kind: 'time', source_id: e.id, description: e.description, date: e.worked_on, quantity: toDuration(e.minutes),
      unit_price: toMoney(e.hourly_rate), amount: toMoney(entryValue(e)), max_amount: null, tax_category: 'standard', user: person(e.lawyer_id),
    }))
  const expenses = db.expenses
    .filter((e) => e.matter_id === matter.id && !invoiceWith('expense', e.id, except))
    .toSorted((a, b) => a.spent_on.localeCompare(b.spent_on))
    .map((e): BillableItem => ({
      kind: 'expense', source_id: e.id, description: e.description, date: e.spent_on, quantity: '1',
      unit_price: toMoney(e.amount), amount: toMoney(e.amount), max_amount: null, tax_category: e.tax_category, user: null,
    }))
  return [...time, ...expenses, ...feeItems(matter, except)]
}

function feeItems({ id, fee, opened_on }: DbMatter, except?: string): BillableItem[] {
  const item = (kind: DbLine['kind'], source_id: string, description: LocalizedText, amount: number, partial = false): BillableItem => ({
    kind, source_id, description, date: null, quantity: '1', unit_price: toMoney(amount), amount: toMoney(amount),
    max_amount: partial ? toMoney(amount) : null, tax_category: 'standard', user: null,
  })
  if (fee?.type === 'fixed') {
    const left = fee.amount - usedOf('fixed', id, except)
    return left > 0 ? [item('fixed', id, { en: 'Agreed fixed fee', ar: 'الأتعاب الثابتة المتفق عليها' }, left, true)] : []
  }
  if (fee?.type === 'milestone') {
    return fee.milestones.flatMap((milestone, i) => {
      const source = `${id}/M${i + 1}`
      return usedOf('milestone', source, except) > 0 ? [] : [item('milestone', source, milestone.title, milestone.amount)]
    })
  }
  if (fee?.type === 'retainer') {
    const [year, month] = today().split('-').map(Number) as [number, number]
    return Array.from({ length: RETAINER_MONTHS }, (_, i) => new Date(Date.UTC(year, month - 1 - i, 1)).toISOString().slice(0, 7))
      .filter((key) => key >= opened_on.slice(0, 7))
      .flatMap((key) => {
        const source = `${id}/${key}`
        const name = MONTHS(key)
        return usedOf('retainer', source, except) > 0
          ? []
          : [item('retainer', source, { en: `Monthly retainer, ${name.en}`, ar: `الأتعاب الشهرية، ${name.ar}` }, fee.monthly_amount)]
      })
  }
  return []
}

// ---------------------------------------------------------------------------------------------
// Lines

const ALREADY_BILLED: LocalizedText = {
  en: 'This item is already on another invoice or is no longer available to bill.',
  ar: 'هذا البند مُدرج في فاتورة أخرى أو لم يعد متاحًا للفوترة.',
}
const TOO_MUCH: LocalizedText = { en: 'This is more than what is left of the agreed fee.', ar: 'المبلغ أكبر من المتبقي من الأتعاب المتفق عليها.' }

/**
 * Checks and prices lines sent by the UI. For anything with a source the API uses its own quantity and
 * price, so nobody can bill an hour at another rate or bill it twice.
 */
export function readLines(value: unknown, matter: DbMatter | null, except?: string, supplyDate = today()): { lines: DbLine[]; errors: Errors } {
  const rows = Array.isArray(value) ? (value as Body[]) : []
  const errors: Errors = {}
  const items = matter ? billableItems(matter, except) : []
  const seen = new Set<string>()
  const existing = db.invoices.find((i) => i.id === except)?.lines ?? db.quotations.find((q) => q.id === except)?.lines ?? []
  const lines = rows.flatMap((row, index): DbLine[] => {
    const bad = (field: string, error: LocalizedText) => {
      errors[`lines.${index}.${field}`] ??= error
    }
    const kind = isOneOf(LINE_KINDS, row.kind) ? row.kind : 'other'
    const source_id = kind === 'other' ? null : text(row.source_id)
    const item = items.find((candidate) => candidate.kind === kind && candidate.source_id === source_id)
    if (kind !== 'other' && (!item || seen.has(`${kind}:${source_id}`))) bad('description', ALREADY_BILLED)
    seen.add(`${kind}:${source_id}`)

    const quantity = item?.quantity ?? text(row.quantity)
    let unit_price = item ? parseHundredths(item.unit_price)! : parseHundredths(row.unit_price)
    if (item?.max_amount) {
      unit_price = parseHundredths(row.unit_price)
      if (unit_price && unit_price > parseHundredths(item.max_amount)!) bad('unit_price', TOO_MUCH)
    }
    if (!unit_price) bad('unit_price', INVALID)
    const gross = grossOf(kind, quantity, unit_price ?? 0)
    if (gross === null) bad('quantity', INVALID)
    const discount_type = isOneOf(DISCOUNT_TYPES, row.discount_type) ? row.discount_type : 'none'
    const discount_value = discount_type === 'none' ? '' : text(row.discount_value)
    if (discountOf(discount_type, discount_value, gross ?? 0) === null) {
      bad('discount_value', { en: 'The discount is not valid or is larger than the line.', ar: 'الخصم غير صحيح أو أكبر من قيمة البند.' })
    }
    const category = db.taxCategories.find((c) => c.code === row.tax_category)
    if (!category) bad('tax_category', REQUIRED)
    const description = text(row.description)
    if (!description) bad('description', REQUIRED)
    // Unchanged text keeps its translation.
    const known = [item?.description, ...existing.map((l) => l.description)].find((d) => d && [d.en, d.ar].includes(description))
    const draft: LineDraft = {
      kind, source_id, description: known ?? typed(description), quantity, unit_price: unit_price ?? 0,
      discount_type, discount_value, tax_category: category?.code ?? 'standard', tax_rate: category ? rateOn(category.code, supplyDate) : 0,
    }
    return [makeLine(`L${index + 1}`, draft)]
  })
  return { lines, errors }
}

export const toLine = (line: DbLine, visible = true): InvoiceLine => ({
  id: line.id,
  kind: line.kind,
  source_id: visible ? line.source_id : null,
  description: visible ? line.description : null,
  quantity: line.quantity,
  unit_price: toMoney(line.unit_price),
  discount_type: line.discount_type,
  discount_value: line.discount_value,
  discount: toMoney(line.discount),
  tax_category: line.tax_category,
  tax_rate: toMoney(line.tax_rate),
  net: toMoney(line.net),
  vat: toMoney(line.vat),
  total: toMoney(line.net + line.vat),
})

export function toTotals(lines: DbLine[]): Totals {
  const { net, vat, total } = sumLines(lines)
  const discount = sum(lines.map((l) => l.discount))
  const categories = [...new Set(lines.map((l) => l.tax_category))]
  return {
    subtotal: toMoney(net + discount),
    discount: toMoney(discount),
    net: toMoney(net),
    vat: toMoney(vat),
    total: toMoney(total),
    taxes: categories.map((code) => {
      const own = lines.filter((l) => l.tax_category === code)
      const totals = sumLines(own)
      return {
        category: code, name: db.taxCategories.find((c) => c.code === code)!.name, rate: toMoney(own[0]!.tax_rate),
        net: toMoney(totals.net), vat: toMoney(totals.vat),
      }
    }),
  }
}

// ---------------------------------------------------------------------------------------------
// What the API sends

export function toInvoiceItem(user: DbUser, i: DbInvoice): InvoiceItem {
  const client = clientOfMatter(i.matter_id)
  const status = invoiceStatus(i)
  return {
    id: i.id,
    client: { id: client.id, name: client.name },
    matter: matterRef(user, i.matter_id),
    issued_on: i.draft ? null : i.issued_on,
    due_on: i.draft ? null : i.due_on,
    days_overdue: status === 'overdue' ? daysBetween(i.due_on, today()) : 0,
    status,
    e_invoice: invoiceEStatus(i, client),
    total: toMoney(i.total),
    balance: toMoney(invoiceBalance(i)),
  }
}

export const toPayment = (p: DbInvoice['payments'][number]): Payment => ({
  id: p.id, paid_on: p.paid_on, amount: toMoney(p.amount), method: p.method, reference: p.reference,
  recorded_by: person(p.by), reversal: p.amount < 0,
})

export function toCreditNoteItem(user: DbUser, note: DbCreditNote): CreditNoteItem {
  const invoice = db.invoices.find((i) => i.id === note.invoice_id)!
  const { id, name } = clientOfMatter(invoice.matter_id)
  return {
    id: note.id, invoice_id: note.invoice_id, client: { id, name }, issued_on: note.issued_on, kind: note.kind,
    reason: canName(user, invoice.matter_id) ? note.reason : null, e_invoice: statusOf(note.e_invoice),
    net: toMoney(note.net), vat: toMoney(note.vat), total: toMoney(note.total),
  }
}

export function toCreditNote(user: DbUser, note: DbCreditNote): CreditNote {
  const invoice = db.invoices.find((i) => i.id === note.invoice_id)!
  const notes = creditNotesOf(invoice)
  // A second note starts from what the first one left.
  const invoiced = invoice.net - sum(notes.slice(0, notes.indexOf(note)).map((earlier) => earlier.net))
  return {
    ...toCreditNoteItem(user, note),
    client: toParty(clientOfMatter(invoice.matter_id), note),
    matter: matterRef(user, invoice.matter_id),
    invoice_issued_on: invoice.issued_on,
    occurred_on: note.occurred_on,
    invoiced_net: toMoney(invoiced),
    correct_net: toMoney(invoiced - note.net),
    lines: note.lines.map((l) => toLine(l, canName(user, invoice.matter_id))),
    totals: toTotals(note.lines),
    issued_by: person(note.by),
    firm: toFirm(note.firm ?? db.firm),
  }
}

export function toInvoice(user: DbUser, i: DbInvoice): Invoice {
  const visible = canName(user, i.matter_id)
  const manage = can(user, 'billing.manage')
  const approve = can(user, 'billing.approve')
  const isDraft = i.draft && !i.cancelled
  const owed = owedToClient(i)
  return {
    ...toInvoiceItem(user, i),
    client: toParty(clientOfMatter(i.matter_id), i),
    supply_date: i.supply_date,
    payment_terms_days: i.terms_days,
    payment_means: i.payment_means,
    notes: visible ? i.notes : { en: '', ar: '' },
    quotation_id: i.quotation_id,
    lines: i.lines.map((l) => toLine(l, visible)),
    totals: toTotals(i.lines),
    paid: toMoney(paidOn(i)),
    credited: toMoney(creditedOn(i)),
    owed_to_client: owed > 0 ? toMoney(owed) : null,
    payments: i.payments.map(toPayment),
    credit_notes: creditNotesOf(i).map((note) => toCreditNoteItem(user, note)),
    created_by: person(i.created_by),
    created_at: i.created_at,
    issued_by: i.issued_by ? person(i.issued_by) : null,
    cancelled: i.cancelled && { ...i.cancelled, by: person(i.cancelled.by), reason: visible ? i.cancelled.reason : { en: '', ar: '' } },
    firm: toFirm(i.firm ?? db.firm),
    activity: i.log
      .map((entry, n) => ({ id: `${i.id}-${n}`, description: entry.text, actor: person(entry.by).name, created_at: entry.at }))
      .toReversed(),
    can: {
      edit: isDraft && manage && visible,
      issue: isDraft && approve && visible,
      cancel: isDraft && manage,
      pay: isIssued(i) && manage && invoiceBalance(i) > 0,
      credit: isIssued(i) && approve && visible && creditedOn(i) < i.total,
    },
  }
}

export function quotationStatus(q: DbQuotation): QuotationStatus {
  return (q.status === 'draft' || q.status === 'sent') && q.valid_until < today() ? 'expired' : q.status
}

export function toQuotationItem(user: DbUser, q: DbQuotation): QuotationItem {
  const { id, name } = clientOfMatter(q.matter_id)
  return {
    id: q.id, client: { id, name }, matter: matterRef(user, q.matter_id),
    title: canName(user, q.matter_id) ? q.title : null,
    created_on: q.created_on, valid_until: q.valid_until, status: quotationStatus(q), total: toMoney(q.total),
  }
}

export function toQuotation(user: DbUser, q: DbQuotation): Quotation {
  const visible = canName(user, q.matter_id)
  const manage = can(user, 'billing.manage') && visible
  const status = quotationStatus(q)
  return {
    ...toQuotationItem(user, q),
    lines: q.lines.map((l) => toLine(l, visible)),
    totals: toTotals(q.lines),
    notes: visible ? q.notes : { en: '', ar: '' },
    invoice_id: q.invoice_id,
    created_by: person(q.created_by),
    sent_at: q.sent_at,
    accepted_at: q.accepted_at,
    can: {
      // An expired draft can be given a new date; one that was sent cannot change.
      edit: manage && q.status === 'draft',
      send: manage && status === 'draft',
      decide: manage && status === 'sent',
      convert: manage && status === 'accepted',
    },
  }
}

export function toExpense(user: DbUser, e: DbExpense): Expense {
  const { id, name } = clientOfMatter(e.matter_id)
  const invoice = invoiceWith('expense', e.id)
  const visible = canName(user, e.matter_id)
  return {
    id: e.id, matter: matterRef(user, e.matter_id), client: { id, name }, date: e.spent_on,
    description: visible ? e.description : null, amount: toMoney(e.amount), tax_category: e.tax_category,
    recorded_by: person(e.created_by),
    status: !invoice ? 'unbilled' : invoice.draft ? 'on_draft' : 'billed',
    invoice_id: invoice?.id ?? null,
    can_edit: can(user, 'billing.manage') && visible && !invoice,
  }
}

// ---------------------------------------------------------------------------------------------
// Changes shared by several requests

export function logInvoice(user: DbUser, i: DbInvoice, at: string, en: string, ar: string): void {
  i.log.push({ text: { en, ar }, by: user.id, at })
}

/** Money received for an invoice. Also used when a transfer from client funds is approved or reversed. */
export function addPayment(
  user: DbUser,
  invoice: DbInvoice,
  payment: Omit<DbInvoice['payments'][number], 'id' | 'by'>,
): DbInvoice['payments'][number] {
  const all = db.invoices.flatMap((i) => i.payments)
  const last = Math.max(0, ...all.map((p) => Number(p.id.slice(4)) || 0))
  const row = { ...payment, id: `RCT-${String(last + 1).padStart(4, '0')}`, by: user.id }
  invoice.payments.push(row)
  return row
}

export const dueDate = (issuedOn: string, terms: number) => addDays(issuedOn, terms)
