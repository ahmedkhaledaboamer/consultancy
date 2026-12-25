import { db } from '@/mocks/db'
import { addDays, today } from '@/mocks/db/clock'
import { shiftMonth } from '@/mocks/periods'
import { as, INVOICE, send, sendTwice, upload } from '../harness'

const REASON = 'Booked on the wrong account'
const entry = {
  date: today(), description: 'Rent of this month', reference: 'INV-7781',
  lines: [{ account_id: 'ACC-5200', debit: '7500.00', credit: '', note: 'Office rent' }, { account_id: 'ACC-1330', debit: '', credit: '7500.00', note: '' }],
}
const expense = {
  date: today(), payee: 'Sample Stationery LLC', description: 'Paper and folders', account_id: 'ACC-5230', paid_from: 'ACC-1120', reference: 'BILL-204', net: '320.00',
  tax_category: 'standard', receipt: null,
}

const bill = {
  supplier: 'Sample Print LLC', trn: '100999999900003', number: 'SP-1', issued_on: today(), due_on: addDays(today(), 30), net: '200.00', tax_category: 'standard', vat: '',
  file: null,
}
const cost = { date: today(), description: 'Printing', account_id: 'ACC-5230', paid_from: 'ACC-1110', reference: 'FT-9001' }

export default async function accounting() {
  await send('listAccounts')
  const account = { code: '5450', name_en: 'Courier costs', name_ar: 'مصاريف التوصيل', parent_id: 'ACC-5000', group: false }
  const { id } = await send<{ id: string }>('createAccount', { body: account })
  const at = { path: { id } }
  await send('updateAccount', { ...at, body: { ...account, name_en: 'Courier and postage' } })
  await send('updateAccount', { ...at, body: { ...account, code: '1450' }, status: 422 })
  await send('changeAccountStatus', { ...at, body: { active: false } })
  await send('changeAccountStatus', { ...at, body: { active: 'no' }, status: 422 })
  await send('changeAccountStatus', { path: { id: 'ACC-1110' }, body: { active: false }, status: 409 })
  await send('removeAccount', { path: { id: 'ACC-1110' }, status: 409 })
  await send('removeAccount', at)
  await send('getAccountLedger', { path: { id: 'ACC-1110' }, query: { from: addDays(today(), -120), to: today() } })
  await send('getAccountLedger', { path: { id: 'ACC-1110' }, query: { from: '2026-02-01', to: '2026-01-01' }, status: 422 })
  await send('getAccountLedger', { path: { id: 'ACC-1000' }, status: 404 })

  as('accountant')
  const preview = await send<{ balanced: boolean }>('previewJournalEntry', { body: { lines: entry.lines } })
  if (!preview.balanced) throw new Error('The sample entry should balance.')
  await send('createJournalEntry', { body: { ...entry, date: addDays(today(), 1) }, status: 422 })
  await send('createJournalEntry', { body: { ...entry, date: '2025-12-31' }, status: 422 })
  const draft = await sendTwice<{ id: string }>('createJournalEntry', { body: entry })
  const drafted = { path: { id: draft.id } }
  await send('reverseJournalEntry', { ...drafted, body: { date: today(), reason: REASON }, status: 409 })
  await send('updateJournalEntry', { ...drafted, body: { ...entry, lines: [entry.lines[0], { ...entry.lines[1], credit: '7000.00' }] } })
  await send('postJournalEntry', { ...drafted, status: 422 })
  await send('updateJournalEntry', { ...drafted, body: { ...entry, lines: [] }, status: 422 })
  // A control account belongs to its own module.
  await send('updateJournalEntry', { ...drafted, body: { ...entry, lines: [entry.lines[0], { ...entry.lines[1], account_id: 'ACC-1310' }] }, status: 422 })
  await send('updateJournalEntry', { ...drafted, body: entry })
  await send('postJournalEntry', drafted)
  await send('postJournalEntry', { ...drafted, status: 409 })
  await send('updateJournalEntry', { ...drafted, body: entry, status: 409 })
  await send('removeJournalEntry', { ...drafted, status: 409 })
  await send('reverseJournalEntry', { ...drafted, body: { date: today(), reason: '' }, status: 422 })
  await send('reverseJournalEntry', { ...drafted, body: { date: today(), reason: REASON } })
  await send('reverseJournalEntry', { ...drafted, body: { date: today(), reason: REASON }, status: 409 })
  await send('getJournalEntry', drafted)
  await send('getJournalEntry', { path: { id: `AJ-${INVOICE}` } })
  await send('reverseJournalEntry', { path: { id: `AJ-${INVOICE}` }, body: { date: today(), reason: REASON }, status: 409 })
  const other = await send<{ id: string }>('createJournalEntry', { body: entry })
  await send('removeJournalEntry', { path: { id: other.id } })
  await send('listJournalEntries', { query: { search: 'inv', status: 'posted', source: 'invoice', account: 'ACC-4100', from: '2026-01-01', to: today(), sort: '-total' } })
  for (const page of [1, 2, 3]) await send('listJournalEntries', { query: { per_page: 50, page } })

  await send('listOfficeExpenses', { query: { search: 'oex', status: 'recorded', account: 'ACC-5230', sort: 'payee' } })
  await send('previewOfficeExpense', { body: { date: today(), net: '320.00', tax_category: 'standard' } })
  await send('previewOfficeExpense', { body: { date: today(), net: '320.00', tax_category: 'standard', vat: '16.01' } })
  const spent = await sendTwice<{ id: string }>('createOfficeExpense', { body: { ...expense, receipt: await upload('receipt.pdf') } })
  await send('downloadExpenseReceipt', { path: { id: spent.id } })
  db.officeExpenses.find((row) => row.id === spent.id)!.receipt!.key = 'lost'
  await send('downloadExpenseReceipt', { path: { id: spent.id }, status: 410 })
  await send('downloadExpenseReceipt', { path: { id: 'OEX-0001' }, status: 404 })
  await send('reverseOfficeExpense', { path: { id: spent.id }, body: { reason: 'no' }, status: 422 })
  await send('reverseOfficeExpense', { path: { id: spent.id }, body: { reason: REASON } })
  await send('reverseOfficeExpense', { path: { id: spent.id }, body: { reason: REASON }, status: 409 })
  await send('listOfficeExpenses', { query: { status: 'reversed' } })
  await send('listOfficeExpenses', { query: { per_page: 100 } })

  await send('listSupplierInvoices', { query: { search: 'example', status: 'overdue', sort: 'due_on' } })
  await send('listSupplierInvoices', { query: { per_page: 100 } })
  const came = await sendTwice<{ id: string }>('createSupplierInvoice', { body: { ...bill, file: await upload('invoice.pdf') } })
  const supplied = { path: { id: came.id } }
  await send('createSupplierInvoice', { body: bill, status: 422 })
  await send('updateSupplierInvoice', { ...supplied, body: { ...bill, vat: '12.00' }, status: 422 })
  await send('updateSupplierInvoice', { ...supplied, body: { ...bill, vat: '10.01' } })
  await send('downloadSupplierInvoiceFile', supplied)
  await send('paySupplierInvoice', { ...supplied, body: { ...cost, date: addDays(today(), 1) }, status: 422 })
  const paid = await sendTwice<{ expense_id: string }>('paySupplierInvoice', { ...supplied, body: cost })
  await send('updateSupplierInvoice', { ...supplied, body: bill, status: 409 })
  await send('refuseSupplierInvoice', { ...supplied, body: { reason: REASON }, status: 409 })
  await send('listOfficeExpenses', { query: { search: 'sample print' } })
  await send('reverseOfficeExpense', { path: { id: paid.expense_id }, body: { reason: REASON } })
  await send('refuseSupplierInvoice', { ...supplied, body: { reason: 'no' }, status: 422 })
  await send('refuseSupplierInvoice', { ...supplied, body: { reason: REASON } })
  db.supplierInvoices.find((row) => row.id === came.id)!.file!.key = 'lost'
  await send('downloadSupplierInvoiceFile', { ...supplied, status: 410 })
  await send('downloadSupplierInvoiceFile', { path: { id: 'SIN-0002' }, status: 404 })

  const range = { from: `${today().slice(0, 4)}-01-01`, to: today() }
  for (const name of ['trial-balance', 'profit-loss', 'balance-sheet', 'vat', 'reconciliation']) {
    await send('getAccountingReport', { path: { name }, query: range })
  }
  await send('getAccountingReport', { path: { name: 'vat' }, query: { from: range.to, to: range.from }, status: 422 })
  await send('getAccountingPeriods')

  as('partner')
  const last = db.closedThrough!
  const next = shiftMonth(last, 1)
  await send('closeAccountingMonth', { body: { month: shiftMonth(next, 1) }, status: 409 })
  await send('closeAccountingMonth', { body: { month: next } })
  await send('reopenAccountingMonth', { body: { month: last, reason: REASON }, status: 409 })
  await send('reopenAccountingMonth', { body: { month: next, reason: 'no' }, status: 422 })
  await send('reopenAccountingMonth', { body: { month: next, reason: REASON } })
}
