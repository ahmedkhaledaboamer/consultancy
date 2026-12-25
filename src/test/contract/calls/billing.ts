import { today } from '@/mocks/db/clock'
import { db } from '@/mocks/db'
import { as, HIDDEN_MATTER, MATTER, numbered, send, sendTwice } from '../harness'

const REASON = 'Agreed with the client'
const line = (values: object = {}) => ({
  kind: 'other', source_id: null, description: 'Advice', quantity: '1', unit_price: '1000.00', discount_type: 'percent', discount_value: '10', tax_category: 'standard', ...values,
})
const place = { client_id: 'CL-1006', matter_id: MATTER }
const draft = { ...place, supply_date: today(), payment_terms_days: '30', payment_means: 'bank_transfer', notes: 'Thank you', lines: [line()] }
const payment = { paid_on: today(), amount: '100.00', method: 'bank_transfer', reference: 'FT-0001' }
const quotation = { ...place, title: 'Sample quotation', valid_until: '2030-12-31', notes: '', lines: [line({ discount_type: 'none', discount_value: '' })] }
const expense = { matter_id: MATTER, date: today(), description: 'Court fee', amount: '250.00', tax_category: 'out_of_scope' }

interface Item { kind: string; source_id: string; quantity: string; unit_price: string; tax_category: string }

export default async function billing() {
  await send('getBillingSettings')
  await send('getBillingSummary')
  await send('getBillingSummary', { query: { matter: MATTER } })
  await send('getBillingSummary', { query: { matter: 'NOPE' }, status: 404 })
  const items = await send<Item[]>('listBillableItems', { query: { matter: MATTER } })
  await send('listBillableItems', { query: { matter: 'NOPE' }, status: 404 })
  await send('previewInvoice', { body: { matter_id: MATTER, lines: [line()], supply_date: today() } })
  await send('previewInvoice', { body: { matter_id: MATTER, lines: [line({ unit_price: 'free' })] }, status: 422 })
  await send('previewInvoice', { body: { credit_invoice_id: 'NOPE', lines: [] }, status: 404 })
  await send('getAgingReport')

  await send('listInvoices', { query: { status: 'overdue', client: 'CL-1006', search: 'inv', sort: '-balance' } })
  await send('listInvoices', { query: { status: 'unpaid', matter: MATTER, per_page: 50 } })
  const hour = items.find((item) => item.kind === 'time')!
  const lines = [line({ kind: 'time', source_id: hour.source_id, quantity: hour.quantity, unit_price: hour.unit_price }), line()]
  const { id } = await sendTwice<{ id: string }>('createInvoice', { body: { ...draft, lines } })
  await send('listBillableItems', { query: { matter: MATTER, invoice: id } })
  await send('updateInvoice', { path: { id }, body: { ...draft, lines, notes: 'Thank you for your trust' } })
  await send('updateInvoice', { path: { id }, body: { ...draft, lines: [] }, status: 422 })
  await send('recordInvoicePayment', { path: { id }, body: payment, status: 409 })
  await send('createCreditNote', { path: { id }, body: { kind: 'tax_error', occurred_on: today(), reason: REASON, lines: [] }, status: 409 })
  const recorded = db.timeEntries.find((row) => row.id === hour.source_id)!
  recorded.status = 'rejected'
  await send('issueInvoice', { path: { id }, status: 422 })
  recorded.status = 'approved'
  const issued = await send<{ lines: { id: string }[] }>('issueInvoice', { path: { id } })
  await send('issueInvoice', { path: { id }, status: 409 })
  await send('updateInvoice', { path: { id }, body: { ...draft, lines }, status: 409 })
  await send('cancelInvoice', { path: { id }, body: { reason: REASON }, status: 409 })
  const paid = await send<{ payments: { id: string }[] }>('recordInvoicePayment', { path: { id }, body: payment, key: 'c0a80101-0000-4000-8000-000000000001' })
  // The same key again: the first answer, and no second payment.
  const again = await send<{ payments: unknown[] }>('recordInvoicePayment', { path: { id }, body: payment, key: 'c0a80101-0000-4000-8000-000000000001' })
  if (again.payments.length !== paid.payments.length) throw new Error('A repeated payment was recorded twice.')
  await send('recordInvoicePayment', { path: { id }, body: { ...payment, amount: '99999999.00' }, status: 422 })
  await send('getReceipt', { path: { id: paid.payments[0]!.id } })
  const credit = { kind: 'price_changed', occurred_on: today(), reason: REASON, lines: [{ line_id: issued.lines[1]!.id, net: '50.00' }] }
  await send('previewInvoice', { body: { credit_invoice_id: id, lines: credit.lines } })
  await send('createCreditNote', { path: { id }, body: { ...credit, kind: 'other' }, status: 422 })
  const note = await send<{ id: string }>('createCreditNote', { path: { id }, body: credit })
  await send('getCreditNote', { path: { id: note.id } })
  await send('listCreditNotes', { query: { sort: '-total' } })
  await send('getInvoice', { path: { id } })
  const other = await send<{ id: string }>('createInvoice', { body: draft })
  // A tax rate that is no longer the one of the supply date.
  db.invoices.find((row) => row.id === other.id)!.lines[0]!.tax_rate = 9_00
  await send('issueInvoice', { path: { id: other.id }, status: 409 })
  await send('cancelInvoice', { path: { id: other.id }, body: { reason: 'no' }, status: 422 })
  await send('cancelInvoice', { path: { id: other.id }, body: { reason: REASON } })

  await send('listQuotations', { query: { status: 'sent', search: 'quo' } })
  const offer = await sendTwice<{ id: string }>('createQuotation', { body: quotation })
  const at = { path: { id: offer.id } }
  await send('updateQuotation', { ...at, body: { ...quotation, title: 'Sample quotation, second round' } })
  await send('updateQuotation', { ...at, body: { ...quotation, title: '' }, status: 422 })
  await send('decideQuotation', { ...at, body: { decision: 'accepted' }, status: 409 })
  await send('convertQuotation', { ...at, status: 409 })
  await send('sendQuotation', at)
  await send('sendQuotation', { ...at, status: 409 })
  await send('updateQuotation', { ...at, body: quotation, status: 409 })
  await send('decideQuotation', { ...at, body: { decision: 'maybe' }, status: 422 })
  await send('decideQuotation', { ...at, body: { decision: 'accepted' } })
  await send('getQuotation', at)
  await send('convertQuotation', at)

  await send('listExpenses', { query: { matter: MATTER, status: 'unbilled', search: 'fee' } })
  const cost = await sendTwice<{ id: string }>('createExpense', { body: expense })
  await send('updateExpense', { path: { id: cost.id }, body: { ...expense, amount: '275.50' } })
  await send('updateExpense', { path: { id: cost.id }, body: { ...expense, amount: '' }, status: 422 })
  const billed = db.invoices.filter((row) => !row.cancelled).flatMap((row) => row.lines).find((row) => row.kind === 'expense')!.source_id!
  await send('updateExpense', { path: { id: billed }, body: expense, status: 409 })

  as('accountant')
  for (const page of [1, 2, 3, 4]) await send('listInvoices', { query: { per_page: 10, page } })
  await send('getInvoice', { path: { id: numbered(db.invoices, '-0026') } })
  await send('listInvoices', { query: { matter: HIDDEN_MATTER }, status: 403 })
  await send('listExpenses', { query: { per_page: 100 } })
  await send('listQuotations', { query: { per_page: 100 } })
}
