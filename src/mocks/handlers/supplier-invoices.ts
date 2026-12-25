import { http, HttpResponse } from 'msw'
import type { SupplierInvoice } from '@/features/accounting/types'
import type { LocalizedText } from '@/lib/types'
import { person, typed } from '../access'
import { db, persist } from '../db'
import { nowIso, today } from '../db/clock'
import { parseHundredths, toMoney } from '../db/money'
import type { DbUser } from '../db/types'
import type { DbSupplierInvoice } from '../db/types-office'
import { readFile } from '../files'
import { can, fail, guarded, INVALID, invalid, notFound, paginate, readBody, REQUIRED, text, translate, url } from '../http'
import { financial } from '../idempotency'
import { nextId } from '../ids'
import { vatAt } from '../lines'
import { readUpload } from '../litigation-links'
import { normalize } from '../text'
import { FILE_GONE, fileOf, takeUpload } from '../uploads'
import { addOfficeExpense, readAmount, readCost } from './accounting'
import { reasonError } from './clients'

// Invoices that come in. People enter what they received from the provider or on paper. Each one is paid once,
// which makes an office expense of it.

type Errors = Record<string, LocalizedText>
type Body = Record<string, unknown>
const DATE = /^\d{4}-\d{2}-\d{2}$/
/** A supplier rounds the VAT in another way than we do. More than this is a mistake. */
const ROUNDING = 100

const bad = (errors: Errors) => Object.keys(errors).length > 0
const answer = (data: unknown, status = 200) => {
  persist()
  return HttpResponse.json({ data }, { status })
}

/** A reversed expense no longer counts, so the invoice is open again. */
const expenseOf = (row: DbSupplierInvoice) => db.officeExpenses.find((e) => e.supplier_invoice_id === row.id && !e.reversed)
const statusOf = (row: DbSupplierInvoice): SupplierInvoice['status'] => (row.refused ? 'refused' : expenseOf(row) ? 'paid' : 'open')

function toSupplierInvoice(user: DbUser, row: DbSupplierInvoice): SupplierInvoice {
  const status = statusOf(row)
  const change = status === 'open' && can(user, 'accounting.manage')
  return {
    id: row.id, supplier: row.supplier, trn: row.trn, number: row.number, issued_on: row.issued_on, due_on: row.due_on,
    overdue: status === 'open' && row.due_on !== null && row.due_on < today(), net: toMoney(row.net), tax_category: row.tax_category, tax_rate: toMoney(row.tax_rate),
    vat: toMoney(row.vat), vat_typed: row.vat === vatAt(row.net, row.tax_rate) ? null : toMoney(row.vat), total: toMoney(row.net + row.vat), file: row.file && { file_name: row.file.file_name, size: row.file.size }, status,
    expense_id: expenseOf(row)?.id ?? null, refused: row.refused && { reason: row.refused.reason, by: person(row.refused.by), at: row.refused.at },
    received_by: person(row.created_by), can: { edit: change, pay: change, refuse: change },
  }
}

function readSupplierInvoice(user: DbUser, body: Body, except?: string) {
  const errors: Errors = {}
  const [supplier, trn, number, issued_on, due_on, typedVat] =
    [body.supplier, body.trn, body.number, body.issued_on, body.due_on, body.vat].map(text) as [string, string, string, string, string, string]
  if (!supplier) errors.supplier = REQUIRED
  if (!number) errors.number = REQUIRED
  if (!DATE.test(issued_on)) errors.issued_on = REQUIRED
  else if (issued_on > today()) errors.issued_on = { en: 'The date is in the future.', ar: 'التاريخ في المستقبل.' }
  if (due_on && !DATE.test(due_on)) errors.due_on = INVALID
  else if (due_on && due_on < issued_on) errors.due_on = { en: 'The due date is before the invoice date.', ar: 'تاريخ الاستحقاق قبل تاريخ الفاتورة.' }

  const amount = readAmount(body, issued_on, errors)
  const vat = typedVat ? parseHundredths(typedVat) : amount.vat
  if (vat === null) errors.vat = INVALID
  else if (Math.abs(vat - amount.vat) > ROUNDING) {
    errors.vat = { en: 'This differs from the rate by more than one dirham. Check the amount and the category.', ar: 'الفرق عن النسبة أكثر من درهم واحد. راجع المبلغ والفئة الضريبية.' }
  }
  if (trn && !/^\d{15}$/.test(trn)) errors.trn = { en: 'A tax registration number has 15 digits.', ar: 'يتكون رقم التسجيل الضريبي من 15 رقمًا.' }
  else if (!trn && vat) errors.trn = { en: 'A supplier who charges VAT has a tax registration number.', ar: 'المورد الذي يحتسب الضريبة لديه رقم تسجيل ضريبي.' }

  const twin = db.supplierInvoices.find((row) =>
    row.id !== except && !row.refused && normalize(row.number) === normalize(number) &&
    (row.trn || trn ? row.trn === trn : normalize(row.supplier) === normalize(supplier)))
  if (number && twin) errors.number = { en: `This invoice is already entered as ${twin.id}.`, ar: `هذه الفاتورة مُدخلة بالفعل برقم ${twin.id}.` }

  const { upload, error } = readUpload(user, body.file)
  if (error) errors.file = error
  return { errors, upload, values: { supplier, trn: trn || null, number, issued_on, due_on: due_on || null, ...amount, vat: vat ?? 0 } }
}

function withOpen(handler: (info: { row: DbSupplierInvoice; user: DbUser; request: Request }) => Response | Promise<Response>) {
  return financial('accounting.manage', ({ request, params, user }) => {
    const row = db.supplierInvoices.find((s) => s.id === params.id)
    if (!row) return notFound(request)
    if (statusOf(row) !== 'open') return fail(409, translate(request, { en: 'This invoice has been paid or refused.', ar: 'سبق سداد هذه الفاتورة أو رفضها.' }))
    return handler({ row, user, request })
  })
}

export const supplierInvoiceHandlers = [
  http.get(url('/accounting/supplier-invoices'), guarded('accounting.view', ({ request, user }) => {
    const params = new URL(request.url).searchParams
    const search = normalize(params.get('search')?.trim() ?? '')
    const status = params.get('status')
    const rows = db.supplierInvoices
      .filter((s) => normalize([s.id, s.supplier, s.number, s.trn].join(' ')).includes(search))
      .map((s) => toSupplierInvoice(user, s))
      .filter((s) => !status || (status === 'overdue' ? s.overdue : s.status === status))
    return HttpResponse.json(paginate(request, rows, {
      issued_on: (s) => s.issued_on, due_on: (s) => s.due_on ?? '9999', supplier: (s) => s.supplier, total: (s) => parseHundredths(s.total) ?? 0,
    }, '-issued_on'))
  })),

  http.post(url('/accounting/supplier-invoices'), financial('accounting.manage', async ({ request, user }) => {
    const { errors, upload, values } = readSupplierInvoice(user, await readBody(request))
    if (bad(errors)) return invalid(request, errors)
    if (upload) takeUpload(upload)
    const row: DbSupplierInvoice = {
      ...values, id: nextId('SIN-', db.supplierInvoices), file: upload && fileOf(upload), created_by: user.id, created_at: nowIso(), refused: null,
    }
    db.supplierInvoices.push(row)
    return answer(toSupplierInvoice(user, row), 201)
  })),

  http.put(url('/accounting/supplier-invoices/:id'), withOpen(async ({ row, user, request }) => {
    const { errors, upload, values } = readSupplierInvoice(user, await readBody(request), row.id)
    if (bad(errors)) return invalid(request, errors)
    if (upload) takeUpload(upload)
    Object.assign(row, values, upload && { file: fileOf(upload) })
    return answer(toSupplierInvoice(user, row))
  })),

  http.post(url('/accounting/supplier-invoices/:id/payment'), withOpen(async ({ row, user, request }) => {
    const { errors, values } = readCost(await readBody(request))
    if (!errors.date && values.date < row.issued_on) errors.date = { en: 'The date is before the invoice date.', ar: 'التاريخ قبل تاريخ الفاتورة.' }
    if (bad(errors)) return invalid(request, errors)
    const { supplier, net, tax_category, tax_rate, vat, file } = row
    addOfficeExpense(user, { ...values, payee: supplier, net, tax_category, tax_rate, vat, receipt: file, supplier_invoice_id: row.id })
    return answer(toSupplierInvoice(user, row), 201)
  })),

  http.post(url('/accounting/supplier-invoices/:id/refuse'), withOpen(async ({ row, user, request }) => {
    const { reason } = await readBody(request)
    const errors = reasonError(reason)
    if (errors) return invalid(request, errors)
    row.refused = { reason: typed(reason), by: user.id, at: nowIso() }
    return answer(toSupplierInvoice(user, row))
  })),

  http.get(url('/accounting/supplier-invoices/:id/file'), guarded('accounting.view', async ({ request, params }) => {
    const stored = db.supplierInvoices.find((s) => s.id === params.id)?.file
    if (!stored) return notFound(request)
    const file = stored.key && (await readFile(stored.key))
    return file ? new HttpResponse(file, { headers: { 'Content-Type': stored.mime } }) : fail(410, translate(request, FILE_GONE))
  })),
]
