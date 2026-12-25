import type {
  PortalDocument, PortalHearing, PortalInvoice, PortalInvoiceDetail, PortalMatter, PortalMatterDetail, PortalSummary,
} from '@/features/portal/types'
import type { LocalizedText } from '@/lib/types'
import { matterTitle, person } from './access'
import { creditedOn, findMatter, invoiceBalance, invoiceStatus, isIssued, paidOn, toLine, toTotals } from './billing'
import { db } from './db'
import { courtName, option } from './db/court-lists'
import { sum, toMoney } from './db/money'
import type { DbHearing } from './db/litigation-types'
import type { DbClient, DbMatter, DbUser } from './db/types'
import type { DbDocument, DbDocumentVersion, DbInvoice, DbLine } from './db/types-work'
import { kindOf } from './documents'
import { fundBalance, movementsOf } from './funds'
import { parseDuration, toDuration } from './lines'
import { caseOf } from './litigation'
import { notify } from './notify'
import { toFirm, toParty } from './parties'

// Everything a client may see. Each answer is put together field by field, so a new internal field can never
// show up here by itself. A confidential matter, and all that belongs to it, does not exist in the portal:
// the person who signs in for a company is not always somebody who may know about it.

export const clientOf = (user: DbUser): DbClient | undefined => db.clients.find((c) => c.id === user.client_id)

const isOpenToClient = (m: DbMatter) => !m.confidential && ['active', 'on_hold', 'closed'].includes(m.status)
export const mattersOf = (user: DbUser) =>
  db.matters.filter((m) => user.client_id !== undefined && m.client_id === user.client_id && isOpenToClient(m))
const mine = (user: DbUser, matterId: string) => mattersOf(user).some((m) => m.id === matterId)

const ref = (matterId: string) => ({ id: matterId, title: matterTitle(findMatter(matterId)!) })

export function toPortalMatter(m: DbMatter): PortalMatter {
  return {
    id: m.id, title: matterTitle(m), type: m.type, status: m.status === 'closed' ? 'closed' : m.status === 'on_hold' ? 'on_hold' : 'open',
    opened_on: m.opened_on, consultant: person(m.lawyer_id).name,
  }
}

// ---- Documents

/** The newest version that was there when the document was shared. Later drafts stay inside the firm. */
export const sharedVersion = (d: DbDocument): DbDocumentVersion | undefined => d.versions.findLast((v) => v.at <= (d.shared?.at ?? ''))

export const documentsOf = (user: DbUser) =>
  db.documents.filter((d) =>
    user.client_id !== undefined && d.client_id === user.client_id && d.shared && !d.archived && !d.confidential && sharedVersion(d) &&
    (d.matter_id === null || mine(user, d.matter_id)),
  ).toSorted((a, b) => b.shared!.at.localeCompare(a.shared!.at))

export function toPortalDocument(d: DbDocument): PortalDocument {
  const version = sharedVersion(d)!
  return {
    id: d.id, title: d.title, category: d.category, matter: d.matter_id ? ref(d.matter_id) : null, file_name: version.file_name, kind: kindOf(version.mime),
    size: version.size, shared_at: d.shared!.at,
  }
}

// ---- Invoices

export const invoicesOf = (user: DbUser) =>
  db.invoices.filter((i) => isIssued(i) && mine(user, i.matter_id)).toSorted((a, b) => b.issued_on.localeCompare(a.issued_on) || b.id.localeCompare(a.id))

export function toPortalInvoice(i: DbInvoice): PortalInvoice {
  const status = invoiceStatus(i)
  return {
    id: i.id, matter: ref(i.matter_id), issued_on: i.issued_on, due_on: i.due_on,
    status: status === 'overdue' || status === 'paid' || status === 'credited' || status === 'partially_paid' ? status : 'due',
    total: toMoney(i.total), balance: toMoney(invoiceBalance(i)),
  }
}

/** Recorded time becomes one line for each tax rate. What was done, and by whom, is for the firm. */
function clientLines(lines: DbLine[]): DbLine[] {
  const isTime = (l: DbLine) => l.kind === 'time'
  const time = lines.filter(isTime)
  const taxes = [...new Set(time.map((l) => l.tax_category))]
  const merged = taxes.map((tax, n): DbLine => {
    const own = time.filter((l) => l.tax_category === tax)
    const hours = toDuration(sum(own.map((l) => parseDuration(l.quantity) ?? 0)))
    const [net, discount] = [sum(own.map((l) => l.net)), sum(own.map((l) => l.discount))]
    return {
      ...own[0]!, id: `T${n + 1}`, kind: 'other', source_id: null, quantity: '1', unit_price: net + discount, discount_type: 'none', discount_value: '', discount, net,
      vat: sum(own.map((l) => l.vat)), description: { en: `Professional services, ${hours} hours`, ar: `خدمات مهنية، ${hours} ساعة` },
    }
  })
  return [...merged, ...lines.filter((l) => !isTime(l))]
}

export function toPortalInvoiceDetail(user: DbUser, i: DbInvoice): PortalInvoiceDetail {
  return {
    ...toPortalInvoice(i), supply_date: i.supply_date, client: toParty(clientOf(user)!, i),
    lines: clientLines(i.lines).map((l, n) => ({ ...toLine(l), id: `${n + 1}`, kind: 'other', source_id: null })),
    totals: toTotals(i.lines), paid: toMoney(paidOn(i)), credited: toMoney(creditedOn(i)),
    payments: i.payments.map((p) => ({ id: p.id, paid_on: p.paid_on, amount: toMoney(p.amount), method: p.method })), firm: toFirm(i.firm ?? db.firm),
  }
}

// ---- Hearings and client money

/** Date, place and kind of what is ahead. Preparation, people and links stay inside the firm. */
export const hearingsOf = (user: DbUser, matterId?: string): PortalHearing[] =>
  db.hearings
    .filter((h: DbHearing) => !h.outcome && Date.parse(h.starts_at) >= Date.now() && mine(user, caseOf(h).matter_id) && (!matterId || caseOf(h).matter_id === matterId))
    .toSorted((a, b) => a.starts_at.localeCompare(b.starts_at))
    .map((h) => ({ id: h.id, starts_at: h.starts_at, type: option('hearing_types', h.type_id).name, court: courtName(h.court_id).name, matter: ref(caseOf(h).matter_id) }))

const heldFor = (m: DbMatter) => fundBalance(movementsOf(m.client_id, m.id))

export function toPortalMatterDetail(user: DbUser, m: DbMatter): PortalMatterDetail {
  return {
    ...toPortalMatter(m), held: toMoney(heldFor(m)), hearings: hearingsOf(user, m.id),
    documents: documentsOf(user).filter((d) => d.matter_id === m.id).map(toPortalDocument),
    invoices: invoicesOf(user).filter((i) => i.matter_id === m.id).map(toPortalInvoice),
  }
}

export function toSummary(user: DbUser): PortalSummary {
  const invoices = invoicesOf(user)
  const { name, phone, email } = db.firm
  return {
    client: clientOf(user)!.name, open_matters: mattersOf(user).filter((m) => m.status !== 'closed').length,
    outstanding: toMoney(sum(invoices.map(invoiceBalance))), overdue_invoices: invoices.filter((i) => invoiceStatus(i) === 'overdue').length,
    documents: documentsOf(user).length, held: toMoney(sum(mattersOf(user).map(heldFor))), next_hearing: hearingsOf(user)[0] ?? null,
    firm: { name, phone, email },
  }
}

/** In-app news for the people of a client. It says that something is there, never what it is about. */
export function notifyClient(target: { client_id: string; matter_id: string | null }, url: string, title: LocalizedText, body: LocalizedText): void {
  if (target.matter_id && !isOpenToClient(findMatter(target.matter_id)!)) return
  for (const user of db.users) {
    // With the matter on it, the message disappears should the matter become confidential later.
    if (user.client_id === target.client_id && !user.disabled) {
      notify({ permission: 'portal.view', user_id: user.id, matter_id: target.matter_id ?? undefined, url }, title, body)
    }
  }
}
