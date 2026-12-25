import { http, HttpResponse } from 'msw'
import {
  ENTRY_SOURCES, ENTRY_STATUSES, REPORTS, type Account, type AccountLedger, type EntrySource, type JournalEntry, type JournalEntryItem,
  type OfficeExpense, type Period, type PeriodOverview,
} from '@/features/accounting/types'
import type { Permission } from '@/lib/permissions'
import type { LocalizedText } from '@/lib/types'
import { person, typed } from '../access'
import { db, persist } from '../db'
import { nowIso, today } from '../db/clock'
import { parseHundredths, sum, toMoney } from '../db/money'
import { ACCOUNT, accountId } from '../db/seed-accounting'
import type { DbUser } from '../db/types'
import type { DbAccount, DbJournalEntry, DbJournalLine, DbOfficeExpense } from '../db/types-office'
import { readFile } from '../files'
import { can, fail, guarded, INVALID, invalid, isOneOf, notFound, paginate, readBody, REQUIRED, text, translate, url } from '../http'
import { financial } from '../idempotency'
import { nextId } from '../ids'
import {
  accountRef, allEntries, childrenOf, findAccount, inTreeOrder, movements, onNormalSide, postedEntries, totalOf, type LedgerEntry,
} from '../ledger'
import { vatAt } from '../lines'
import { readUpload } from '../litigation-links'
import { CLOSED_PERIOD, isClosed, lastDay, shiftMonth } from '../periods'
import { reports } from '../reports'
import { rateOn } from '../tax-rates'
import { normalize } from '../text'
import { FILE_GONE, fileOf, takeUpload } from '../uploads'
import { reasonError } from './clients'

type Errors = Record<string, LocalizedText>
type Body = Record<string, unknown>
const DATE = /^\d{4}-\d{2}-\d{2}$/
const FUTURE: LocalizedText = { en: 'The date is in the future.', ar: 'التاريخ في المستقبل.' }
const refuse = (request: Request, en: string, ar: string, status = 409) => fail(status, translate(request, { en, ar }))
const bad = (errors: Errors) => Object.keys(errors).length > 0

/** A day that can still be posted to. */
export function dateError(value: string): LocalizedText | null {
  if (!DATE.test(value)) return REQUIRED
  if (value > today()) return FUTURE
  return isClosed(value) ? CLOSED_PERIOD : null
}

const answer = (data: unknown, status = 200) => {
  persist()
  return HttpResponse.json({ data }, { status })
}

// ---------------------------------------------------------------------------------------------
// Accounts

const isUsed = (id: string) =>
  db.journal.some((e) => e.lines.some((l) => l.account_id === id)) || db.officeExpenses.some((e) => e.account_id === id || e.paid_from === id)

function usesOf(a: DbAccount): Account['uses'] {
  if (a.group || !a.active) return []
  return [
    ...(a.control ? [] : ['entry' as const]),
    ...(!a.control && !a.system && (a.type === 'expense' || a.type === 'asset') ? ['expense' as const] : []),
    ...([ACCOUNT.bank, ACCOUNT.petty].map(accountId).includes(a.id) || (a.parent_id === accountId('1100') && !a.control) ? ['payment' as const] : []),
  ]
}

function toAccounts(user: DbUser): Account[] {
  const totals = movements(postedEntries(), '0000', today())
  const manage = can(user, 'accounting.manage')
  const netOf = (a: DbAccount): number => {
    if (a.group) return sum(childrenOf(a.id).map(netOf))
    const row = totals.get(a.id)
    return row ? onNormalSide(a.type, row.debit, row.credit) : 0
  }
  return inTreeOrder().map(({ account: a, depth }) => {
    const own = manage && !a.system
    return {
      id: a.id, code: a.code, name: a.name, type: a.type, parent_id: a.parent_id, depth, group: a.group, active: a.active, system: a.system,
      control: a.control, client_money: a.client_money, balance: toMoney(netOf(a)), uses: usesOf(a),
      can: { edit: manage, deactivate: own && a.active, activate: own && !a.active, remove: own && !isUsed(a.id) && childrenOf(a.id).length === 0 },
    }
  })
}
const toAccount = (user: DbUser, id: string) => toAccounts(user).find((a) => a.id === id)!

function readAccount(body: Body, existing?: DbAccount): { errors: Errors; parent: DbAccount | undefined; code: string } {
  const errors: Errors = {}
  const code = text(body.code)
  const parent = existing ? findAccount(existing.parent_id) : findAccount(body.parent_id)
  if (!text(body.name_en)) errors.name_en = REQUIRED
  if (!text(body.name_ar)) errors.name_ar = REQUIRED
  if (!existing && !parent) errors.parent_id = REQUIRED
  else if (!existing && (!parent!.group || !parent!.active)) errors.parent_id = { en: 'Choose an active heading.', ar: 'اختر عنوانًا رئيسيًا نشطًا.' }
  else if (!existing && parent!.client_money) {
    errors.parent_id = { en: 'Client money has fixed accounts, so it always matches the client funds module.', ar: 'حسابات أموال العملاء ثابتة لتبقى مطابقة لسجل أموال العملاء.' }
  }
  if (!/^\d{4}$/.test(code)) errors.code = { en: 'Use four digits.', ar: 'استخدم أربعة أرقام.' }
  else if (db.accounts.some((a) => a.code === code && a !== existing)) errors.code = { en: 'This number is already in use.', ar: 'هذا الرقم مستخدم من قبل.' }
  else if (parent && code[0] !== parent.code[0]) {
    errors.code = { en: `Accounts under this heading start with ${parent.code[0]}.`, ar: `تبدأ أرقام الحسابات تحت هذا العنوان بالرقم ${parent.code[0]}.` }
  } else if (existing && code !== existing.code && (existing.system || isUsed(existing.id))) {
    errors.code = { en: 'The number of an account with entries cannot change.', ar: 'لا يمكن تغيير رقم حساب عليه قيود.' }
  }
  return { errors, parent, code }
}

// ---------------------------------------------------------------------------------------------
// Journal

/** Who may open the document behind an automatic entry. */
const OPENS: Record<EntrySource, Permission> = {
  manual: 'accounting.view', invoice: 'billing.view', payment: 'billing.view', credit_note: 'billing.view', client_expense: 'billing.view',
  office_expense: 'accounting.view', client_funds: 'client_funds.view', advocate_payment: 'advocates.view', payroll: 'hr.salaries',
}

const toEntryItem = ({ id, date, description, reference, source, status, lines }: LedgerEntry): JournalEntryItem => ({
  id, date, description, reference, source, status, total: toMoney(totalOf(lines, 'debit')),
})

function toEntry(user: DbUser, entry: LedgerEntry): JournalEntry {
  const [debit, credit] = [totalOf(entry.lines, 'debit'), totalOf(entry.lines, 'credit')]
  const manage = can(user, 'accounting.manage') && entry.manual !== null
  const draft = entry.status === 'draft'
  const { manual } = entry
  return {
    ...toEntryItem(entry),
    lines: entry.lines.map((l) => ({
      account: accountRef(l.account_id), debit: l.debit ? toMoney(l.debit) : null, credit: l.credit ? toMoney(l.credit) : null, note: l.note,
    })),
    total_debit: toMoney(debit),
    total_credit: toMoney(credit),
    difference: toMoney(debit - credit),
    source_url: can(user, OPENS[entry.source]) ? entry.url : null,
    reverses: entry.reverses,
    reversed_by: entry.reversed_by,
    created_by: manual && person(manual.created_by),
    created_at: manual && manual.created_at,
    posted_by: manual?.posted_by ? person(manual.posted_by) : null,
    posted_at: manual?.posted_at ?? null,
    can: { edit: manage && draft, post: manage && draft, remove: manage && draft, reverse: manage && entry.status === 'posted' && !entry.reverses },
  }
}

const CONTROL: LocalizedText = {
  en: 'This account changes only through its own module, so the books keep matching it.',
  ar: 'يتغير هذا الحساب من خلال قسمه فقط، حتى تبقى الدفاتر مطابقة له.',
}
const INACTIVE: LocalizedText = { en: 'This account is not active.', ar: 'هذا الحساب غير نشط.' }

function readLines(value: unknown): { lines: DbJournalLine[]; errors: Errors } {
  const errors: Errors = {}
  const rows = Array.isArray(value) ? (value as Body[]) : []
  const lines = rows.map((row, i): DbJournalLine => {
    const account = findAccount(row.account_id)
    const [debitText, creditText] = [text(row.debit), text(row.credit)]
    const [debit, credit] = [debitText ? parseHundredths(debitText) : 0, creditText ? parseHundredths(creditText) : 0]
    if (!account) errors[`lines.${i}.account_id`] = REQUIRED
    else if (account.group) errors[`lines.${i}.account_id`] = INVALID
    else if (!account.active) errors[`lines.${i}.account_id`] = INACTIVE
    else if (account.control) errors[`lines.${i}.account_id`] = CONTROL
    if (debit === null) errors[`lines.${i}.debit`] = INVALID
    if (credit === null) errors[`lines.${i}.credit`] = INVALID
    if (debit !== null && credit !== null && (debit > 0) === (credit > 0)) {
      errors[`lines.${i}.debit`] = { en: 'Enter a debit or a credit, not both.', ar: 'أدخل مبلغًا مدينًا أو دائنًا، وليس كليهما.' }
    }
    return { account_id: account?.id ?? '', debit: debit ?? 0, credit: credit ?? 0, note: typed(row.note) }
  })
  if (lines.length < 2) errors.lines = { en: 'An entry needs at least two lines.', ar: 'يحتاج القيد إلى سطرين على الأقل.' }
  return { lines, errors }
}

function readEntry(body: Body) {
  const { lines, errors } = readLines(body.lines)
  const [date, description] = [text(body.date), text(body.description)]
  const problem = dateError(date)
  if (problem) errors.date = problem
  if (!description) errors.description = REQUIRED
  return { errors, values: { date, description: typed(description), reference: text(body.reference), lines } }
}

/** Seed texts keep their translation while nobody changes them. */
const keep = (old: LocalizedText, next: LocalizedText) => ([old.en, old.ar].includes(next.en) ? old : next)

function withDraft(handler: (info: { entry: DbJournalEntry; user: DbUser; request: Request }) => Response | Promise<Response>) {
  return financial('accounting.manage', ({ request, params, user }) => {
    const found = allEntries().find((e) => e.id === params.id)
    if (!found) return notFound(request)
    if (!found.manual || found.status !== 'draft') {
      return refuse(request, 'A posted entry is locked. Correct it with a reversing entry.', 'القيد المرحّل مقفل. صحّحه بقيد عكسي.')
    }
    return handler({ entry: found.manual, user, request })
  })
}
const entryAnswer = (user: DbUser, id: string, status = 200) => answer(toEntry(user, allEntries().find((e) => e.id === id)!), status)

// ---------------------------------------------------------------------------------------------
// Office expenses

function toOfficeExpense(user: DbUser, e: DbOfficeExpense): OfficeExpense {
  const bill = db.supplierInvoices.find((row) => row.id === e.supplier_invoice_id)
  return {
    id: e.id, date: e.date, payee: e.payee, description: e.description, account: accountRef(e.account_id), paid_from: accountRef(e.paid_from),
    reference: e.reference, net: toMoney(e.net), tax_category: e.tax_category, tax_rate: toMoney(e.tax_rate), vat: toMoney(e.vat), total: toMoney(e.net + e.vat),
    receipt: e.receipt && { file_name: e.receipt.file_name, size: e.receipt.size }, recorded_by: person(e.created_by), entry_id: `AJ-${e.id}`,
    reversed: e.reversed && { reason: e.reversed.reason, date: e.reversed.date, by: person(e.reversed.by), entry_id: `AJ-${e.id}-R` },
    can_reverse: can(user, 'accounting.manage') && !e.reversed,
    supplier_invoice: bill ? { id: bill.id, number: bill.number } : null,
  }
}

/** What a cost was for and how it was paid. Also for an invoice of a supplier. */
export function readCost(body: Body) {
  const errors: Errors = {}
  const [date, description] = [text(body.date), text(body.description)]
  const problem = dateError(date)
  if (problem) errors.date = problem
  if (!description) errors.description = REQUIRED
  const [account, from] = [findAccount(body.account_id), findAccount(body.paid_from)]
  if (!account) errors.account_id = REQUIRED
  else if (!usesOf(account).includes('expense')) errors.account_id = account.active ? INVALID : INACTIVE
  if (!from) errors.paid_from = REQUIRED
  else if (!usesOf(from).includes('payment')) errors.paid_from = from.active ? INVALID : INACTIVE
  return {
    errors, values: { date, description: typed(description), account_id: account?.id ?? '', paid_from: from?.id ?? '', reference: text(body.reference) },
  }
}

/** The amount before VAT and the VAT on it, at the rate of the day. */
export function readAmount(body: Body, date: string, errors: Errors) {
  const net = parseHundredths(body.net)
  if (!net) errors.net = INVALID
  const category = db.taxCategories.find((c) => c.code === body.tax_category)
  if (!category) errors.tax_category = REQUIRED
  const tax_rate = category && DATE.test(date) ? rateOn(category.code, date) : 0
  return { net: net ?? 0, tax_category: category?.code ?? '', tax_rate, vat: vatAt(net ?? 0, tax_rate) }
}

function readExpense(body: Body) {
  const { errors, values } = readCost(body)
  const payee = text(body.payee)
  if (!payee) errors.payee = REQUIRED
  return { errors, values: { ...values, payee, ...readAmount(body, values.date, errors) } }
}

export function addOfficeExpense(user: DbUser, values: Omit<DbOfficeExpense, 'id' | 'created_by' | 'created_at' | 'reversed'>): DbOfficeExpense {
  const expense: DbOfficeExpense = { ...values, id: nextId('OEX-', db.officeExpenses), created_by: user.id, created_at: nowIso(), reversed: null }
  db.officeExpenses.push(expense)
  return expense
}

// ---------------------------------------------------------------------------------------------
// Periods

function toPeriods(user: DbUser): PeriodOverview {
  const entries = allEntries()
  const current = today().slice(0, 7)
  const first = entries[0]?.date.slice(0, 7) ?? current
  const next = db.closedThrough ? shiftMonth(db.closedThrough, 1) : first
  const allowed = can(user, 'accounting.close')
  const months: string[] = []
  for (let month = first; month <= current; month = shiftMonth(month, 1)) months.push(month)
  return {
    closed_through: db.closedThrough,
    open_from: db.closedThrough && `${next}-01`,
    periods: months.toReversed().map((month): Period => {
      const own = entries.filter((e) => e.date.startsWith(month))
      const closed = isClosed(`${month}-01`)
      return {
        month, closed, entries: own.filter((e) => e.status !== 'draft').length, drafts: own.filter((e) => e.status === 'draft').length,
        can: { close: allowed && month === next && month < current, reopen: allowed && month === db.closedThrough },
      }
    }),
    history: db.periodEvents.map((e, i) => ({ id: `PE-${i + 1}`, month: e.month, action: e.action, reason: e.reason, by: person(e.by), at: e.at })).toReversed(),
  }
}

const readRange = (request: Request): { from: string; to: string; errors: Errors } => {
  const params = new URL(request.url).searchParams
  const errors: Errors = {}
  const [from, to] = [params.get('from') || `${today().slice(0, 4)}-01-01`, params.get('to') || today()]
  if (!DATE.test(from)) errors.from = INVALID
  if (!DATE.test(to)) errors.to = INVALID
  if (!bad(errors) && from > to) errors.from = { en: 'The start date is after the end date.', ar: 'تاريخ البداية بعد تاريخ النهاية.' }
  return { from, to, errors }
}

export const accountingHandlers = [
  // ---- Chart of accounts

  http.get(url('/accounting/accounts'), guarded('accounting.view', ({ user }) => HttpResponse.json({ data: toAccounts(user) }))),

  http.post(url('/accounting/accounts'), guarded('accounting.manage', async ({ request, user }) => {
    const body = await readBody(request)
    const { errors, parent, code } = readAccount(body)
    if (bad(errors) || !parent) return invalid(request, errors)
    const account: DbAccount = {
      id: accountId(code), code, name: { en: text(body.name_en), ar: text(body.name_ar) }, type: parent.type, parent_id: parent.id, active: true,
      group: body.group === true, system: false, control: false, client_money: false,
    }
    // A number can be used again after an unused account was removed, but its identifier cannot clash.
    if (findAccount(account.id)) account.id = `${account.id}-${db.accounts.length}`
    db.accounts.push(account)
    return answer(toAccount(user, account.id), 201)
  })),

  http.put(url('/accounting/accounts/:id'), guarded('accounting.manage', async ({ request, params, user }) => {
    const account = findAccount(params.id)
    if (!account) return notFound(request)
    const body = await readBody(request)
    const { errors, code } = readAccount(body, account)
    if (bad(errors)) return invalid(request, errors)
    Object.assign(account, { code, name: { en: text(body.name_en), ar: text(body.name_ar) } })
    return answer(toAccount(user, account.id))
  })),

  http.post(url('/accounting/accounts/:id/status'), guarded('accounting.manage', async ({ request, params, user }) => {
    const account = findAccount(params.id)
    if (!account) return notFound(request)
    const { active } = await readBody(request)
    if (typeof active !== 'boolean') return invalid(request, { active: REQUIRED })
    if (!active) {
      if (account.system) return refuse(request, 'Automatic entries use this account, so it stays active.', 'تستخدم القيود التلقائية هذا الحساب، لذا يبقى نشطًا.')
      if (childrenOf(account.id).some((child) => child.active)) {
        return refuse(request, 'There are active accounts below this heading. Deactivate them first.', 'توجد حسابات نشطة تحت هذا العنوان. أوقفها أولًا.')
      }
      const balance = toAccount(user, account.id).balance
      if (balance !== '0.00' && ['asset', 'liability', 'equity'].includes(account.type)) {
        return refuse(request, `The account still has a balance of AED ${balance}. Move it to another account first.`, `لا يزال رصيد الحساب ${balance} درهم. انقله إلى حساب آخر أولًا.`)
      }
    } else if (account.parent_id && !findAccount(account.parent_id)!.active) {
      return refuse(request, 'The heading above this account is not active.', 'العنوان الرئيسي لهذا الحساب غير نشط.')
    }
    account.active = active
    return answer(toAccount(user, account.id))
  })),

  http.delete(url('/accounting/accounts/:id'), guarded('accounting.manage', ({ request, params, user }) => {
    const account = findAccount(params.id)
    if (!account) return notFound(request)
    if (!toAccount(user, account.id).can.remove) {
      return refuse(request, 'An account with entries, or one the system uses, is never deleted. Deactivate it instead.', 'لا يُحذف حساب عليه قيود أو يستخدمه النظام. أوقفه بدلًا من ذلك.')
    }
    db.accounts = db.accounts.filter((a) => a !== account)
    persist()
    return new HttpResponse(null, { status: 204 })
  })),

  http.get(url('/accounting/accounts/:id/ledger'), guarded('accounting.view', ({ request, params, user }) => {
    const account = findAccount(params.id)
    if (!account || account.group) return notFound(request)
    const { from, to, errors } = readRange(request)
    if (bad(errors)) return invalid(request, errors)
    const entries = postedEntries()
    const lines = entries.flatMap((entry) => entry.lines.filter((l) => l.account_id === account.id).map((line) => ({ entry, line })))
    const net = (line: DbJournalLine) => onNormalSide(account.type, line.debit, line.credit)
    const opening = sum(lines.filter((l) => l.entry.date < from).map((l) => net(l.line)))
    const within = lines.filter((l) => l.entry.date >= from && l.entry.date <= to)
    let balance = opening
    const data: AccountLedger = {
      account: toAccount(user, account.id), from, to, opening: toMoney(opening),
      rows: within.map(({ entry, line }, i) => {
        balance += net(line)
        return {
          id: `${entry.id}-${i}`, entry_id: entry.id, date: entry.date, description: entry.description, debit: line.debit ? toMoney(line.debit) : null,
          credit: line.credit ? toMoney(line.credit) : null, balance: toMoney(balance),
        }
      }),
      debit: toMoney(sum(within.map((l) => l.line.debit))), credit: toMoney(sum(within.map((l) => l.line.credit))), closing: toMoney(balance),
    }
    return HttpResponse.json({ data })
  })),

  // ---- Journal

  http.get(url('/accounting/entries'), guarded('accounting.view', ({ request }) => {
    const params = new URL(request.url).searchParams
    const search = normalize(params.get('search')?.trim() ?? '')
    const is = (name: string, value: string) => !params.get(name) || params.get(name) === value
    const [from, to] = [params.get('from') || '0000', params.get('to') || '9999']
    const rows = allEntries()
      .filter((e) => is('status', e.status) && is('source', e.source) && e.date >= from && e.date <= to)
      .filter((e) => !params.get('account') || e.lines.some((l) => l.account_id === params.get('account')))
      .filter((e) => normalize([e.id, e.reference, e.description.en, e.description.ar].join(' ')).includes(search))
      .map(toEntryItem)
    return HttpResponse.json(paginate(request, rows, {
      date: (e) => `${e.date} ${e.id}`, id: (e) => e.id, total: (e) => parseHundredths(e.total) ?? 0, source: (e) => ENTRY_SOURCES.indexOf(e.source),
      status: (e) => ENTRY_STATUSES.indexOf(e.status),
    }, '-date'))
  })),

  // The only place where the totals of an entry are worked out before saving.
  http.post(url('/accounting/entries/preview'), guarded('accounting.manage', async ({ request }) => {
    const body = await readBody(request)
    const rows = Array.isArray(body.lines) ? (body.lines as Body[]) : []
    const total = (side: 'debit' | 'credit') => sum(rows.map((row) => parseHundredths(row[side]) ?? 0))
    const [debit, credit] = [total('debit'), total('credit')]
    return HttpResponse.json({
      data: { total_debit: toMoney(debit), total_credit: toMoney(credit), difference: toMoney(debit - credit), balanced: debit === credit && debit > 0 },
    })
  })),

  http.post(url('/accounting/entries'), financial('accounting.manage', async ({ request, user }) => {
    const { errors, values } = readEntry(await readBody(request))
    if (bad(errors)) return invalid(request, errors)
    const entry: DbJournalEntry = {
      ...values, id: nextId('JE-', db.journal), status: 'draft', reverses: null, created_by: user.id, created_at: nowIso(), posted_by: null, posted_at: null,
    }
    db.journal.push(entry)
    return entryAnswer(user, entry.id, 201)
  })),

  http.get(url('/accounting/entries/:id'), guarded('accounting.view', ({ request, params, user }) => {
    const entry = allEntries().find((e) => e.id === params.id)
    return entry ? HttpResponse.json({ data: toEntry(user, entry) }) : notFound(request)
  })),

  http.put(url('/accounting/entries/:id'), withDraft(async ({ entry, user, request }) => {
    const { errors, values } = readEntry(await readBody(request))
    if (bad(errors)) return invalid(request, errors)
    const description = keep(entry.description, values.description)
    Object.assign(entry, { ...values, description })
    return entryAnswer(user, entry.id)
  })),

  http.delete(url('/accounting/entries/:id'), guarded('accounting.manage', ({ request, params }) => {
    const entry = db.journal.find((e) => e.id === params.id)
    if (!entry) return notFound(request)
    if (entry.status !== 'draft') return refuse(request, 'A posted entry is never deleted.', 'لا يُحذف القيد المرحّل أبدًا.')
    db.journal = db.journal.filter((e) => e !== entry)
    persist()
    return new HttpResponse(null, { status: 204 })
  })),

  // The rules are checked again: an account or a month can close after the draft was saved.
  http.post(url('/accounting/entries/:id/post'), withDraft(({ entry, user, request }) => {
    const problem = dateError(entry.date)
    if (problem) return invalid(request, { date: problem })
    const lines = entry.lines.map((l) => ({ account_id: l.account_id, debit: l.debit ? toMoney(l.debit) : '', credit: l.credit ? toMoney(l.credit) : '' }))
    const { errors } = readLines(lines)
    if (bad(errors)) return invalid(request, errors)
    const [debit, credit] = [totalOf(entry.lines, 'debit'), totalOf(entry.lines, 'credit')]
    if (debit !== credit) {
      return invalid(request, {
        lines: {
          en: `The entry does not balance: debits are AED ${toMoney(debit)} and credits AED ${toMoney(credit)}.`,
          ar: `القيد غير متوازن: المدين ${toMoney(debit)} درهم والدائن ${toMoney(credit)} درهم.`,
        },
      })
    }
    Object.assign(entry, { status: 'posted', posted_by: user.id, posted_at: nowIso() })
    return entryAnswer(user, entry.id)
  })),

  http.post(url('/accounting/entries/:id/reverse'), financial('accounting.manage', async ({ request, params, user }) => {
    const found = allEntries().find((e) => e.id === params.id)
    if (!found) return notFound(request)
    if (!found.manual) {
      return refuse(request, 'This entry follows its document. Correct the document, for example with a credit note.', 'هذا القيد يتبع مستنده. صحّح المستند نفسه، مثلًا بإشعار دائن.')
    }
    if (!toEntry(user, found).can.reverse) return refuse(request, 'This entry cannot be reversed, or has been already.', 'لا يمكن عكس هذا القيد، أو سبق عكسه.')
    const body = await readBody(request)
    const errors: Errors = { ...reasonError(body.reason) }
    const date = text(body.date)
    const problem = dateError(date)
    if (problem) errors.date = problem
    else if (date < found.date) errors.date = { en: 'The date is before the entry it corrects.', ar: 'التاريخ قبل تاريخ القيد الذي يصححه.' }
    if (bad(errors)) return invalid(request, errors)
    const reason = text(body.reason)
    const reversal: DbJournalEntry = {
      id: nextId('JE-', db.journal), date, reference: found.id, status: 'posted', reverses: found.id,
      description: { en: `Reversal of ${found.id}: ${reason}`, ar: `عكس القيد ${found.id}: ${reason}` },
      lines: found.lines.map((l) => ({ ...l, debit: l.credit, credit: l.debit })), created_by: user.id, created_at: nowIso(), posted_by: user.id, posted_at: nowIso(),
    }
    db.journal.push(reversal)
    return entryAnswer(user, reversal.id, 201)
  })),

  // ---- Office expenses

  http.get(url('/accounting/expenses'), guarded('accounting.view', ({ request, user }) => {
    const params = new URL(request.url).searchParams
    const search = normalize(params.get('search')?.trim() ?? '')
    const status = params.get('status')
    const rows = db.officeExpenses
      .filter((e) => (!params.get('account') || e.account_id === params.get('account')) && (!status || (status === 'reversed') === (e.reversed !== null)))
      .filter((e) => normalize([e.id, e.payee, e.reference, e.description.en, e.description.ar].join(' ')).includes(search))
      .map((e) => toOfficeExpense(user, e))
    return HttpResponse.json(paginate(request, rows, {
      date: (e) => `${e.date} ${e.id}`, payee: (e) => e.payee, total: (e) => parseHundredths(e.total) ?? 0, account: (e) => e.account.code,
    }, '-date'))
  })),

  http.post(url('/accounting/expenses/preview'), guarded('accounting.manage', async ({ request }) => {
    const body = await readBody(request)
    const { net, tax_rate, vat: atRate } = readAmount(body, text(body.date), {})
    const vat = parseHundredths(body.vat) ?? atRate
    return HttpResponse.json({ data: { tax_rate: toMoney(tax_rate), vat: toMoney(vat), total: toMoney(net + vat) } })
  })),

  http.post(url('/accounting/expenses'), financial('accounting.manage', async ({ request, user }) => {
    const body = await readBody(request)
    const { errors, values } = readExpense(body)
    const { upload, error } = readUpload(user, body.receipt)
    if (error) errors.receipt = error
    if (bad(errors)) return invalid(request, errors)
    if (upload) takeUpload(upload)
    return answer(toOfficeExpense(user, addOfficeExpense(user, { ...values, receipt: upload && fileOf(upload), supplier_invoice_id: null })), 201)
  })),

  http.post(url('/accounting/expenses/:id/reverse'), financial('accounting.manage', async ({ request, params, user }) => {
    const expense = db.officeExpenses.find((e) => e.id === params.id)
    if (!expense) return notFound(request)
    if (expense.reversed) return refuse(request, 'This expense has already been reversed.', 'سبق عكس هذا المصروف.')
    const { reason } = await readBody(request)
    const errors = reasonError(reason)
    if (errors) return invalid(request, errors)
    expense.reversed = { reason: typed(reason), date: today(), by: user.id, at: nowIso() }
    return answer(toOfficeExpense(user, expense))
  })),

  http.get(url('/accounting/expenses/:id/receipt'), guarded('accounting.view', async ({ request, params }) => {
    const receipt = db.officeExpenses.find((e) => e.id === params.id)?.receipt
    if (!receipt) return notFound(request)
    const file = receipt.key && (await readFile(receipt.key))
    return file ? new HttpResponse(file, { headers: { 'Content-Type': receipt.mime } }) : fail(410, translate(request, FILE_GONE))
  })),

  // ---- Periods

  http.get(url('/accounting/periods'), guarded('accounting.view', ({ user }) => HttpResponse.json({ data: toPeriods(user) }))),

  http.post(url('/accounting/periods/close'), guarded('accounting.close', async ({ request, user }) => {
    const month = text((await readBody(request)).month)
    const period = toPeriods(user).periods.find((p) => p.month === month)
    if (!period) return invalid(request, { month: INVALID })
    if (!period.can.close) {
      return refuse(request, 'Months are closed one after the other, and only once they have ended.', 'تُقفل الأشهر بالتسلسل، وبعد انتهائها فقط.')
    }
    if (period.drafts > 0) return refuse(request, 'There are draft entries in this month. Post or delete them first.', 'توجد مسودات قيود في هذا الشهر. رحّلها أو احذفها أولًا.')
    if (db.payrolls.some((p) => p.month === month && !p.approved)) {
      return refuse(request, 'The payroll of this month is not approved yet.', 'لم تُعتمد رواتب هذا الشهر بعد.')
    }
    db.closedThrough = month
    db.periodEvents.push({ month, action: 'closed', reason: null, by: user.id, at: nowIso() })
    return answer(toPeriods(user))
  })),

  http.post(url('/accounting/periods/reopen'), guarded('accounting.close', async ({ request, user }) => {
    const { month, reason } = await readBody(request)
    if (!text(month)) return invalid(request, { month: REQUIRED })
    if (!db.closedThrough || month !== db.closedThrough) {
      return refuse(request, 'Only the last closed month can be opened again.', 'يمكن إعادة فتح آخر شهر مقفل فقط.')
    }
    const errors = reasonError(reason)
    if (errors) return invalid(request, errors)
    const [first] = allEntries()
    const before = shiftMonth(db.closedThrough, -1)
    db.periodEvents.push({ month: db.closedThrough, action: 'reopened', reason: typed(reason), by: user.id, at: nowIso() })
    db.closedThrough = first && lastDay(before) >= first.date ? before : null
    return answer(toPeriods(user))
  })),

  // ---- Reports

  http.get(url('/accounting/reports/:name'), guarded('accounting.view', ({ request, params }) => {
    if (!isOneOf(REPORTS, params.name)) return notFound(request)
    const { from, to, errors } = readRange(request)
    if (bad(errors)) return invalid(request, errors)
    return HttpResponse.json({ data: reports[params.name](from, to) })
  })),
]
