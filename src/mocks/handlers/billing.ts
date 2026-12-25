import { http, HttpResponse } from 'msw'
import {
  AGING_BUCKETS, CREDIT_KINDS, INVOICE_STATUSES, PAYMENT_METHODS, QUOTATION_STATUSES, type AgingBucket, type AgingReport, type BillingSummary,
  type CreditKind, type PaymentMeans, type Receipt,
} from '@/features/billing/types'
import type { LocalizedText } from '@/lib/types'
import { canSeeMatter, typed } from '../access'
import {
  addPayment, billableItems, billedBetween, clientOfMatter, creditedOn, creditNotesOf, dueDate, findMatter, invoiceBalance,
  isIssued, isOverdue, logInvoice, readLines, toCreditNote, toCreditNoteItem, toExpense, toInvoice, toInvoiceItem, toLine, toPayment, toQuotation, taxDate,
  toQuotationItem, toTotals,
} from '../billing'
import { db, persist } from '../db'
import { daysBetween, nowIso, today } from '../db/clock'
import { parseHundredths, sum, toMoney } from '../db/money'
import type { DbMatter, DbUser } from '../db/types'
import type { DbCreditNote, DbInvoice, DbLine, DbQuotation } from '../db/types-work'
import { exemptionOn } from '../e-invoice-status'
import { can as hasPermission, fail, forbidden, guarded, INVALID, invalid, isOneOf, notFound, paginate, readBody, REQUIRED, text, translate, url } from '../http'
import { nextId, nextYearlyId } from '../ids'
import { financial } from '../idempotency'
import { makeLine, sumLines } from '../lines'
import { notify } from '../notify'
import { buyerOf, toFirm, toParty } from '../parties'
import { CLOSED_PERIOD, isClosed } from '../periods'
import { notifyClient } from '../portal'
import { rateOn } from '../tax-rates'
import { normalize } from '../text'
import { entryValue, isUnbilled, invoiceWith, toHours } from '../time'
import { reasonError } from './clients'

type Errors = Record<string, LocalizedText>
type Body = Record<string, unknown>
const DATE = /^\d{4}-\d{2}-\d{2}$/
const TERMS_DAYS = 30

const NOT_DRAFT: LocalizedText = {
  en: 'This invoice has been issued and is locked. Use a credit note to correct it.',
  ar: 'صدرت هذه الفاتورة وأصبحت مقفلة. استخدم إشعارًا دائنًا لتصحيحها.',
}
const NO_LINES: LocalizedText = { en: 'Add at least one line.', ar: 'أضف بندًا واحدًا على الأقل.' }
const LARGE_CREDIT: LocalizedText = { en: 'This is more than what is left to credit on this line.', ar: 'المبلغ أكبر من المتبقي القابل للإشعار على هذا البند.' }

const answer = (data: unknown, status = 200) => {
  persist()
  return HttpResponse.json({ data }, { status })
}

function withInvoice(
  permission: 'billing.manage' | 'billing.approve',
  handler: (info: { invoice: DbInvoice; user: DbUser; request: Request }) => Response | Promise<Response>,
  scope: 'draft' | 'issued',
) {
  return financial(permission, ({ request, params, user }) => {
    const invoice = db.invoices.find((i) => i.id === params.id)
    if (!invoice) return notFound(request)
    if (scope === 'draft' && (!invoice.draft || invoice.cancelled)) return fail(409, translate(request, NOT_DRAFT))
    if (scope === 'issued' && !isIssued(invoice)) {
      return fail(409, translate(request, { en: 'This invoice has not been issued.', ar: 'لم تصدر هذه الفاتورة بعد.' }))
    }
    return handler({ invoice, user, request })
  })
}

/** Client and matter, for anything that is billed. */
function readPlace(user: DbUser, body: Body, errors: Errors): DbMatter | null {
  const client = db.clients.find((c) => c.id === body.client_id)
  const matter = db.matters.find((m) => m.id === body.matter_id && canSeeMatter(user, m))
  if (!client) errors.client_id = REQUIRED
  if (!matter) errors.matter_id = REQUIRED
  else if (client && matter.client_id !== client.id) {
    errors.matter_id = { en: 'This matter belongs to another client.', ar: 'هذا الملف يخص عميلًا آخر.' }
    return null
  }
  return matter ?? null
}

function readInvoice(user: DbUser, body: Body, except?: string) {
  const errors: Errors = {}
  const matter = readPlace(user, body, errors)
  const [supply_date, terms] = [text(body.supply_date), text(body.payment_terms_days)]
  const { lines, errors: lineErrors } = readLines(body.lines, matter, except, DATE.test(supply_date) ? supply_date : undefined)
  Object.assign(errors, lineErrors)
  if (lines.length === 0) errors.lines = NO_LINES
  if (!DATE.test(supply_date)) errors.supply_date = REQUIRED
  if (!/^\d{1,3}$/.test(terms)) errors.payment_terms_days = INVALID
  const payment_means: PaymentMeans = isOneOf(PAYMENT_METHODS, body.payment_means) ? body.payment_means : 'bank_transfer'
  if (body.payment_means !== payment_means) errors.payment_means = REQUIRED
  return { errors, matter, values: { lines, ...sumLines(lines), supply_date, terms_days: Number(terms), payment_means, notes: text(body.notes) } }
}

type Draft = Pick<DbInvoice, 'lines' | 'supply_date' | 'terms_days' | 'payment_means' | 'notes'> & { quotation_id?: string }

function newInvoice(user: DbUser, matter: DbMatter, values: Draft): DbInvoice {
  const at = nowIso()
  const invoice: DbInvoice = {
    id: nextYearlyId('INV', db.invoices, today().slice(0, 4)),
    matter_id: matter.id,
    issued_on: today(),
    due_on: dueDate(today(), values.terms_days),
    supply_date: values.supply_date,
    terms_days: values.terms_days,
    draft: true,
    cancelled: null,
    ...sumLines(values.lines),
    lines: values.lines,
    notes: values.notes,
    quotation_id: values.quotation_id ?? null,
    payment_means: values.payment_means,
    payments: [],
    e_invoice: null,
    created_by: user.id,
    created_at: at,
    issued_by: null,
    log: [],
  }
  logInvoice(user, invoice, at, 'Draft created', 'أُنشئت المسودة')
  db.invoices.push(invoice)
  notify(
    { permission: 'billing.approve', matter_id: matter.id, url: `/billing/invoices/${invoice.id}`, except: user.id },
    { en: 'Draft invoice to review', ar: 'مسودة فاتورة للمراجعة' },
    { en: invoice.id, ar: invoice.id },
  )
  return invoice
}

/** Somebody has to send it, and that is not always the person who issues it. */
function askForEInvoice(user: DbUser, paper: DbInvoice | DbCreditNote): void {
  if (paper.e_invoice!.exempt) return
  notify(
    { permission: 'billing.manage', url: `/billing/e-invoices/${paper.id}`, except: user.id },
    { en: 'E-invoice to send', ar: 'فاتورة إلكترونية مطلوب إرسالها' }, { en: paper.id, ar: paper.id },
  )
}

/** Prices the amounts to credit, line by line, at the rate of the original line. */
function readCredit(invoice: DbInvoice, value: unknown): { lines: DbLine[]; errors: Errors } {
  const rows = Array.isArray(value) ? (value as Body[]) : []
  const errors: Errors = {}
  const earlier = creditNotesOf(invoice).flatMap((note) => note.lines)
  const lines = invoice.lines.flatMap((line): DbLine[] => {
    const index = rows.findIndex((row) => row.line_id === line.id)
    const typedNet = text(rows[index]?.net)
    if (!typedNet) return []
    const net = parseHundredths(typedNet)
    const left = line.net - sum(earlier.filter((l) => l.source_id === line.id).map((l) => l.net))
    if (net === 0) return []
    if (net === null) errors[`lines.${index}.net`] = INVALID
    else if (net > left) errors[`lines.${index}.net`] = LARGE_CREDIT
    const credit = makeLine(line.id, {
      kind: 'other', source_id: line.id, description: line.description, quantity: '1', unit_price: net ?? 0, discount_type: 'none',
      discount_value: '', tax_category: line.tax_category, tax_rate: line.tax_rate,
    })
    // The last credit on a line takes the VAT that is left, so rounding never leaves a fils behind.
    if (net === left) credit.vat = line.vat - sum(earlier.filter((l) => l.source_id === line.id).map((l) => l.vat))
    return [credit]
  })
  return { lines, errors }
}

function readQuotation(user: DbUser, body: Body, except?: string) {
  const errors: Errors = {}
  const matter = readPlace(user, body, errors)
  const { lines, errors: lineErrors } = readLines((Array.isArray(body.lines) ? (body.lines as Body[]) : []).map((l) => ({ ...l, kind: 'other' })), matter, except)
  Object.assign(errors, lineErrors)
  if (lines.length === 0) errors.lines = NO_LINES
  const [title, valid_until] = [text(body.title), text(body.valid_until)]
  if (!title) errors.title = REQUIRED
  if (!DATE.test(valid_until)) errors.valid_until = REQUIRED
  else if (valid_until < today()) errors.valid_until = { en: 'Choose today or a later date.', ar: 'اختر تاريخ اليوم أو تاريخًا لاحقًا.' }
  return { errors, matter, values: { title, valid_until, notes: text(body.notes), lines, ...sumLines(lines) } }
}

function withQuotation(handler: (info: { quotation: DbQuotation; user: DbUser; request: Request; can: ReturnType<typeof toQuotation>['can'] }) => Response | Promise<Response>) {
  return financial('billing.manage', ({ request, params, user }) => {
    const quotation = db.quotations.find((q) => q.id === params.id)
    if (!quotation) return notFound(request)
    if (!canSeeMatter(user, findMatter(quotation.matter_id)!)) return forbidden(request)
    return handler({ quotation, user, request, can: toQuotation(user, quotation).can })
  })
}
const wrongStep = (request: Request) =>
  fail(409, translate(request, { en: 'The quotation is not at that stage.', ar: 'عرض السعر ليس في هذه المرحلة.' }))

const keep = (old: LocalizedText, next: string) => ([old.en, old.ar].includes(next) ? old : typed(next))

function agingBucket(daysLate: number): AgingBucket {
  if (daysLate <= 0) return 'current'
  if (daysLate <= 30) return 'd1_30'
  if (daysLate <= 60) return 'd31_60'
  return daysLate <= 90 ? 'd61_90' : 'd90_plus'
}

export const billingHandlers = [
  // Also for office expenses, which need the tax categories.
  http.get(url('/billing/settings'), guarded(null, ({ request, user }) => {
    if (!hasPermission(user, 'billing.view') && !hasPermission(user, 'accounting.manage')) return forbidden(request)
    return HttpResponse.json({ data: { tax_categories: db.taxCategories.map((c) => ({ ...c, rate: toMoney(rateOn(c.code, today())) })), payment_terms_days: TERMS_DAYS, firm: toFirm(db.firm) } })
  })),

  http.get(url('/billing/summary'), guarded('billing.view', ({ request, user }) => {
    const matterId = new URL(request.url).searchParams.get('matter')
    if (matterId) {
      const matter = findMatter(matterId)
      if (!matter) return notFound(request)
      if (!canSeeMatter(user, matter)) return forbidden(request)
    }
    const own = <T extends { matter_id: string }>(rows: T[]) => rows.filter((row) => !matterId || row.matter_id === matterId)
    const invoices = own(db.invoices)
    const time = own(db.timeEntries).filter(isUnbilled)
    const isFree = (id: string) => {
      const invoice = invoiceWith('expense', id)
      return !invoice || invoice.draft
    }
    const credited = sum(invoices.filter(isIssued).flatMap(creditNotesOf).map((note) => note.net))
    const data: BillingSummary = {
      unbilled_time: toMoney(sum(time.map(entryValue))),
      unbilled_hours: toHours(sum(time.map((e) => e.minutes))),
      unbilled_expenses: toMoney(sum(own(db.expenses).filter((e) => isFree(e.id)).map((e) => e.amount))),
      invoiced: matterId ? toMoney(sum(invoices.filter(isIssued).map((i) => i.net)) - credited) : toMoney(billedBetween('0000', '9999')),
      outstanding: toMoney(sum(invoices.map(invoiceBalance))),
      overdue: toMoney(sum(invoices.filter(isOverdue).map(invoiceBalance))),
    }
    return HttpResponse.json({ data })
  })),

  http.get(url('/billing/billable'), guarded('billing.manage', ({ request, user }) => {
    const params = new URL(request.url).searchParams
    const matter = findMatter(params.get('matter'))
    if (!matter) return notFound(request)
    if (!canSeeMatter(user, matter)) return forbidden(request)
    return HttpResponse.json({ data: billableItems(matter, params.get('invoice') ?? undefined) })
  })),

  // The only place where totals are worked out before saving.
  http.post(url('/billing/preview'), guarded('billing.manage', async ({ request, user }) => {
    const body = await readBody(request)
    if (typeof body.credit_invoice_id === 'string') {
      const invoice = db.invoices.find((i) => i.id === body.credit_invoice_id)
      if (!invoice) return notFound(request)
      const { lines, errors } = readCredit(invoice, body.lines)
      if (Object.keys(errors).length > 0) return invalid(request, errors)
      return HttpResponse.json({ data: { lines: lines.map((l) => toLine(l)), totals: toTotals(lines) } })
    }
    const matter = db.matters.find((m) => m.id === body.matter_id && canSeeMatter(user, m)) ?? null
    const supplyDate = text(body.supply_date)
    const { lines, errors } = readLines(body.lines, matter, text(body.except) || undefined, DATE.test(supplyDate) ? supplyDate : undefined)
    if (Object.keys(errors).length > 0) return invalid(request, errors)
    return HttpResponse.json({ data: { lines: lines.map((l) => toLine(l)), totals: toTotals(lines) } })
  })),

  http.get(url('/billing/aging'), guarded('billing.view', () => {
    const open = db.invoices.filter((i) => invoiceBalance(i) > 0)
    const zero = (): Record<AgingBucket, number> => ({ current: 0, d1_30: 0, d31_60: 0, d61_90: 0, d90_plus: 0 })
    const money = (amounts: Record<AgingBucket, number>) =>
      Object.fromEntries(AGING_BUCKETS.map((b) => [b, toMoney(amounts[b])])) as Record<AgingBucket, string>
    const totals = zero()
    const rows = db.clients
      .map((client) => {
        const own = open.filter((i) => clientOfMatter(i.matter_id).id === client.id)
        const amounts = zero()
        for (const invoice of own) {
          const bucket = agingBucket(daysBetween(invoice.due_on, today()))
          amounts[bucket] += invoiceBalance(invoice)
          totals[bucket] += invoiceBalance(invoice)
        }
        return { client, amounts, total: sum(own.map(invoiceBalance)), invoices: own.length }
      })
      .filter((row) => row.invoices > 0)
      .toSorted((a, b) => b.total - a.total)
    const data: AgingReport = {
      as_of: today(),
      rows: rows.map(({ client, amounts, total, invoices }) => ({
        client: { id: client.id, name: client.name }, amounts: money(amounts), total: toMoney(total), invoices,
      })),
      totals: money(totals),
      total: toMoney(sum(Object.values(totals))),
    }
    return HttpResponse.json({ data })
  })),

  // ---- Invoices

  http.get(url('/billing/invoices'), guarded('billing.view', ({ request, user }) => {
    const params = new URL(request.url).searchParams
    const search = normalize(params.get('search')?.trim() ?? '')
    const asked = findMatter(params.get('matter'))
    if (asked && !canSeeMatter(user, asked)) return forbidden(request)
    const status = params.get('status')
    const rows = db.invoices
      .filter((i) => (!asked || i.matter_id === asked.id) && (!params.get('client') || clientOfMatter(i.matter_id).id === params.get('client')))
      .map((i) => toInvoiceItem(user, i))
      .filter((i) => (!status || (status === 'unpaid' ? i.balance !== '0.00' : i.status === status)) &&
        normalize(`${i.id} ${i.client.name.en} ${i.client.name.ar}`).includes(search))
    return HttpResponse.json(paginate(request, rows, {
      id: (i) => i.id,
      client: (i) => translate(request, i.client.name),
      issued_on: (i) => db.invoices.find((row) => row.id === i.id)!.issued_on,
      due_on: (i) => i.due_on ?? '',
      status: (i) => INVOICE_STATUSES.indexOf(i.status),
      total: (i) => parseHundredths(i.total) ?? 0,
      balance: (i) => parseHundredths(i.balance) ?? 0,
    }, '-issued_on'))
  })),

  http.post(url('/billing/invoices'), financial('billing.manage', async ({ request, user }) => {
    const { errors, matter, values } = readInvoice(user, await readBody(request))
    if (Object.keys(errors).length > 0 || !matter) return invalid(request, errors)
    return answer(toInvoice(user, newInvoice(user, matter, { ...values, notes: typed(values.notes) })), 201)
  })),

  http.get(url('/billing/invoices/:id'), guarded('billing.view', ({ request, params, user }) => {
    const invoice = db.invoices.find((i) => i.id === params.id)
    return invoice ? HttpResponse.json({ data: toInvoice(user, invoice) }) : notFound(request)
  })),

  http.put(url('/billing/invoices/:id'), withInvoice('billing.manage', async ({ invoice, user, request }) => {
    if (!canSeeMatter(user, findMatter(invoice.matter_id)!)) return forbidden(request)
    const { errors, matter, values } = readInvoice(user, await readBody(request), invoice.id)
    if (Object.keys(errors).length > 0 || !matter) return invalid(request, errors)
    Object.assign(invoice, { ...values, matter_id: matter.id, notes: keep(invoice.notes, values.notes), due_on: dueDate(today(), values.terms_days) })
    logInvoice(user, invoice, nowIso(), 'Draft updated', 'حُدِّثت المسودة')
    return answer(toInvoice(user, invoice))
  }, 'draft')),

  // From here on the invoice is locked, and its time and expenses are billed.
  http.post(url('/billing/invoices/:id/issue'), withInvoice('billing.approve', ({ invoice, user, request }) => {
    if (!canSeeMatter(user, findMatter(invoice.matter_id)!)) return forbidden(request)
    const entries = invoice.lines.filter((l) => l.kind === 'time').map((l) => db.timeEntries.find((e) => e.id === l.source_id))
    if (entries.some((e) => e?.status !== 'approved')) {
      return fail(422, translate(request, {
        en: 'Some of the time on this invoice is no longer approved or has been billed already.',
        ar: 'بعض الوقت المدرج في هذه الفاتورة لم يعد معتمدًا أو سبقت فوترته.',
      }))
    }
    // The date of supply decides the rate. A draft that is older than a change of rate has to be saved again.
    if (invoice.lines.some((l) => l.tax_rate !== rateOn(l.tax_category, invoice.supply_date))) {
      return fail(409, translate(request, {
        en: 'A tax rate has changed since this draft was saved. Open it, check the totals and save it again.',
        ar: 'تغيّرت نسبة ضريبية منذ حفظ هذه المسودة. افتحها وراجع الإجماليات ثم احفظها من جديد.',
      }))
    }
    for (const entry of entries) entry!.status = 'billed'
    const buyer = buyerOf(clientOfMatter(invoice.matter_id))
    Object.assign(invoice, {
      draft: false, issued_on: today(), due_on: dueDate(today(), invoice.terms_days), issued_by: user.id, firm: structuredClone(db.firm), buyer,
      e_invoice: { exempt: exemptionOn(today(), buyer), attempts: [] },
    })
    askForEInvoice(user, invoice)
    notifyClient(
      { client_id: clientOfMatter(invoice.matter_id).id, matter_id: invoice.matter_id }, `/portal/invoices/${invoice.id}`,
      { en: 'New invoice', ar: 'فاتورة جديدة' }, { en: invoice.id, ar: invoice.id },
    )
    logInvoice(user, invoice, nowIso(), 'Invoice issued', 'صدرت الفاتورة')
    return answer(toInvoice(user, invoice))
  }, 'draft')),

  // The number stays on record as cancelled, so the series has no unexplained gap.
  http.post(url('/billing/invoices/:id/cancel'), withInvoice('billing.manage', async ({ invoice, user, request }) => {
    const { reason } = await readBody(request)
    const errors = reasonError(reason)
    if (errors) return invalid(request, errors)
    invoice.cancelled = { reason: typed(reason), by: user.id, at: nowIso() }
    logInvoice(user, invoice, nowIso(), 'Draft cancelled', 'أُلغيت المسودة')
    return answer(toInvoice(user, invoice))
  }, 'draft')),

  http.post(url('/billing/invoices/:id/payments'), withInvoice('billing.manage', async ({ invoice, user, request }) => {
    const body = await readBody(request)
    const errors: Errors = {}
    const amount = parseHundredths(body.amount)
    const [paid_on, reference] = [text(body.paid_on), text(body.reference)]
    const balance = invoiceBalance(invoice)
    if (!DATE.test(paid_on)) errors.paid_on = REQUIRED
    else if (paid_on > today()) errors.paid_on = { en: 'The payment date is in the future.', ar: 'تاريخ الدفع في المستقبل.' }
    else if (paid_on < invoice.issued_on) errors.paid_on = { en: 'The payment date is before the invoice date.', ar: 'تاريخ الدفع قبل تاريخ الفاتورة.' }
    else if (isClosed(paid_on)) errors.paid_on = CLOSED_PERIOD
    if (!isOneOf(PAYMENT_METHODS, body.method)) {
      errors.method = body.method === 'client_funds'
        ? { en: 'Pay from client funds with a transfer on the client funds page.', ar: 'استخدم التحويل من صفحة أموال العملاء للسداد منها.' }
        : REQUIRED
    }
    if (!reference) errors.reference = REQUIRED
    if (!amount) errors.amount = INVALID
    else if (amount > balance) {
      errors.amount = {
        en: `This is more than the balance. AED ${withCommas(balance)} is still due on this invoice.`,
        ar: `المبلغ أكبر من الرصيد المستحق. المتبقي على هذه الفاتورة ${withCommas(balance)} درهم.`,
      }
    }
    if (Object.keys(errors).length > 0) return invalid(request, errors)
    addPayment(user, invoice, { paid_on, amount: amount!, method: body.method as 'cash', reference, movement_id: null })
    logInvoice(user, invoice, nowIso(), 'Payment recorded', 'سُجّلت دفعة')
    return answer(toInvoice(user, invoice), 201)
  }, 'issued')),

  http.post(url('/billing/invoices/:id/credit-notes'), withInvoice('billing.approve', async ({ invoice, user, request }) => {
    if (!canSeeMatter(user, findMatter(invoice.matter_id)!)) return forbidden(request)
    const body = await readBody(request)
    const { lines, errors } = readCredit(invoice, body.lines)
    Object.assign(errors, reasonError(body.reason))
    if (!isOneOf(CREDIT_KINDS, body.kind)) errors.kind = REQUIRED
    const occurred_on = text(body.occurred_on)
    if (!DATE.test(occurred_on)) errors.occurred_on = REQUIRED
    else if (occurred_on > today()) errors.occurred_on = { en: 'The date is in the future.', ar: 'التاريخ في المستقبل.' }
    else if (occurred_on < taxDate(invoice)) errors.occurred_on = { en: 'The date is before the supply date of the invoice.', ar: 'التاريخ قبل تاريخ توريد الفاتورة.' }
    if (lines.length === 0) errors.lines ??= { en: 'Enter an amount to credit on at least one line.', ar: 'أدخل مبلغًا للإشعار على بند واحد على الأقل.' }
    if (Object.keys(errors).length > 0) return invalid(request, errors)
    const totals = sumLines(lines)
    if (creditedOn(invoice) + totals.total > invoice.total) return invalid(request, { lines: LARGE_CREDIT })
    const note: DbCreditNote = {
      id: nextYearlyId('CRN', db.creditNotes, today().slice(0, 4)), invoice_id: invoice.id, issued_on: today(), kind: body.kind as CreditKind,
      occurred_on, reason: typed(body.reason), lines, ...totals, by: user.id, firm: structuredClone(db.firm), buyer: buyerOf(clientOfMatter(invoice.matter_id)),
      // It goes the way of its invoice.
      e_invoice: { exempt: invoice.e_invoice!.exempt, attempts: [] },
    }
    db.creditNotes.push(note)
    askForEInvoice(user, note)
    logInvoice(user, invoice, nowIso(), `Credit note ${note.id} issued`, `صدر الإشعار الدائن ${note.id}`)
    return answer(toCreditNote(user, note), 201)
  }, 'issued')),

  http.get(url('/billing/receipts/:id'), guarded('billing.view', ({ request, params }) => {
    const invoice = db.invoices.find((i) => i.payments.some((p) => p.id === params.id))
    if (!invoice) return notFound(request)
    const index = invoice.payments.findIndex((p) => p.id === params.id)
    const payment = invoice.payments[index]!
    const before = sum(invoice.payments.slice(0, index + 1).map((p) => p.amount))
    const credited = sum(creditNotesOf(invoice).filter((n) => n.issued_on <= payment.paid_on).map((n) => n.total))
    const data: Receipt = {
      ...toPayment(payment),
      invoice: { id: invoice.id, total: toMoney(invoice.total), balance_after: toMoney(Math.max(0, invoice.total - before - credited)) },
      client: toParty(clientOfMatter(invoice.matter_id)),
      firm: toFirm(db.firm),
    }
    return HttpResponse.json({ data })
  })),

  // ---- Credit notes

  http.get(url('/billing/credit-notes'), guarded('billing.view', ({ request, user }) =>
    HttpResponse.json(paginate(request, db.creditNotes.map((note) => toCreditNoteItem(user, note)), {
      id: (n) => n.id, issued_on: (n) => n.issued_on, client: (n) => translate(request, n.client.name), total: (n) => parseHundredths(n.total) ?? 0,
    }, '-id')),
  )),
  http.get(url('/billing/credit-notes/:id'), guarded('billing.view', ({ request, params, user }) => {
    const note = db.creditNotes.find((n) => n.id === params.id)
    return note ? HttpResponse.json({ data: toCreditNote(user, note) }) : notFound(request)
  })),

  // ---- Quotations

  http.get(url('/billing/quotations'), guarded('billing.view', ({ request, user }) => {
    const params = new URL(request.url).searchParams
    const search = normalize(params.get('search')?.trim() ?? '')
    const rows = db.quotations
      .map((q) => toQuotationItem(user, q))
      .filter((q) => (!params.get('status') || q.status === params.get('status')) &&
        normalize([q.id, q.client.name.en, q.client.name.ar, q.title?.en, q.title?.ar].join(' ')).includes(search))
    return HttpResponse.json(paginate(request, rows, {
      id: (q) => q.id, client: (q) => translate(request, q.client.name), created_on: (q) => q.created_on, valid_until: (q) => q.valid_until,
      status: (q) => QUOTATION_STATUSES.indexOf(q.status), total: (q) => parseHundredths(q.total) ?? 0,
    }, '-id'))
  })),

  http.post(url('/billing/quotations'), financial('billing.manage', async ({ request, user }) => {
    const { errors, matter, values } = readQuotation(user, await readBody(request))
    if (Object.keys(errors).length > 0 || !matter) return invalid(request, errors)
    const quotation: DbQuotation = {
      ...values, id: nextYearlyId('QUO', db.quotations, today().slice(0, 4)), matter_id: matter.id, title: typed(values.title), notes: typed(values.notes),
      created_on: today(), status: 'draft', invoice_id: null, created_by: user.id, sent_at: null, accepted_at: null,
    }
    db.quotations.push(quotation)
    return answer(toQuotation(user, quotation), 201)
  })),

  http.get(url('/billing/quotations/:id'), guarded('billing.view', ({ request, params, user }) => {
    const quotation = db.quotations.find((q) => q.id === params.id)
    return quotation ? HttpResponse.json({ data: toQuotation(user, quotation) }) : notFound(request)
  })),

  http.put(url('/billing/quotations/:id'), withQuotation(async ({ quotation, user, request, can }) => {
    if (!can.edit) return wrongStep(request)
    const { errors, matter, values } = readQuotation(user, await readBody(request), quotation.id)
    if (Object.keys(errors).length > 0 || !matter) return invalid(request, errors)
    Object.assign(quotation, {
      ...values, matter_id: matter.id, title: keep(quotation.title, values.title), notes: keep(quotation.notes, values.notes),
    })
    return answer(toQuotation(user, quotation))
  })),

  http.post(url('/billing/quotations/:id/send'), withQuotation(({ quotation, user, request, can }) => {
    if (!can.send) return wrongStep(request)
    Object.assign(quotation, { status: 'sent', sent_at: nowIso() })
    return answer(toQuotation(user, quotation))
  })),

  http.post(url('/billing/quotations/:id/decision'), withQuotation(async ({ quotation, user, request, can }) => {
    if (!can.decide) return wrongStep(request)
    const { decision } = await readBody(request)
    if (!isOneOf(['accepted', 'declined'], decision)) return invalid(request, { decision: INVALID })
    Object.assign(quotation, { status: decision, accepted_at: decision === 'accepted' ? nowIso() : null })
    return answer(toQuotation(user, quotation))
  })),

  http.post(url('/billing/quotations/:id/convert'), withQuotation(({ quotation, user, request, can }) => {
    if (!can.convert) return wrongStep(request)
    const invoice = newInvoice(user, findMatter(quotation.matter_id)!, {
      lines: quotation.lines.map((l) => makeLine(l.id, { ...l, tax_rate: rateOn(l.tax_category, today()) })), supply_date: today(), terms_days: TERMS_DAYS,
      payment_means: 'bank_transfer', notes: quotation.notes, quotation_id: quotation.id,
    })
    Object.assign(quotation, { status: 'converted', invoice_id: invoice.id })
    return answer(toInvoice(user, invoice), 201)
  })),

  // ---- Expenses

  http.get(url('/billing/expenses'), guarded('billing.view', ({ request, user }) => {
    const params = new URL(request.url).searchParams
    const search = normalize(params.get('search')?.trim() ?? '')
    const asked = findMatter(params.get('matter'))
    if (asked && !canSeeMatter(user, asked)) return forbidden(request)
    const rows = db.expenses
      .filter((e) => !asked || e.matter_id === asked.id)
      .map((e) => toExpense(user, e))
      .filter((e) => (!params.get('status') || e.status === params.get('status')) &&
        normalize([e.id, e.client.name.en, e.client.name.ar, e.description?.en, e.description?.ar].join(' ')).includes(search))
    return HttpResponse.json(paginate(request, rows, {
      date: (e) => e.date, client: (e) => translate(request, e.client.name), amount: (e) => parseHundredths(e.amount) ?? 0, id: (e) => e.id,
    }, '-date'))
  })),
  http.post(url('/billing/expenses'), financial('billing.manage', ({ request, user }) => saveExpense(request, user))),
  http.put(url('/billing/expenses/:id'), financial('billing.manage', ({ request, user, params }) => saveExpense(request, user, String(params.id)))),
]

const withCommas = (fils: number) => toMoney(fils).replace(/\B(?=(\d{3})+(?!\d))/g, ',')

async function saveExpense(request: Request, user: DbUser, id?: string) {
  const existing = db.expenses.find((e) => e.id === id)
  if (id && !existing) return notFound(request)
  if (existing && !toExpense(user, existing).can_edit) {
    return fail(409, translate(request, { en: 'This expense is on an invoice and cannot be changed.', ar: 'هذا المصروف مدرج في فاتورة ولا يمكن تعديله.' }))
  }
  const body = await readBody(request)
  const errors: Errors = {}
  const matter = db.matters.find((m) => m.id === body.matter_id && canSeeMatter(user, m))
  const amount = parseHundredths(body.amount)
  const [date, description] = [text(body.date), text(body.description)]
  if (!matter) errors.matter_id = REQUIRED
  if (!DATE.test(date)) errors.date = REQUIRED
  else if (date > today()) errors.date = { en: 'The date is in the future.', ar: 'التاريخ في المستقبل.' }
  else if (isClosed(date) || (existing && isClosed(existing.spent_on))) errors.date = CLOSED_PERIOD
  if (!description) errors.description = REQUIRED
  if (!amount) errors.amount = INVALID
  if (!db.taxCategories.some((c) => c.code === body.tax_category)) errors.tax_category = REQUIRED
  if (Object.keys(errors).length > 0) return invalid(request, errors)
  const values = { matter_id: matter!.id, spent_on: date, amount: amount!, tax_category: text(body.tax_category) }
  const expense = existing ?? { id: nextId('EXP-', db.expenses), created_by: user.id, description: typed(description), ...values }
  if (existing) Object.assign(existing, { ...values, description: keep(existing.description, description) })
  else db.expenses.push(expense)
  return answer(toExpense(user, expense), existing ? 200 : 201)
}

