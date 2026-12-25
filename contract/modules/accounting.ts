import { KEPT_TEXT, MONEY, REASON, REQUIRED, SEARCH } from '../text'
import type { ContractModule } from '../types'

const NAMES = 'Automatic entries name the number of their document, never a client or a matter. Text that people typed is shown as it is.'
const POSTING_DATE = 'Required, `YYYY-MM-DD`, not in the future and not in a closed month.'
const OPEN_ONLY = { 409: 'The invoice has been paid or refused. Also while a request with the same key is still running.' }
const RUNNING = 'Also while a request with the same key is still running.'
const RANGE = { from: 'First day, `YYYY-MM-DD`. Without it: 1 January of this year.', to: 'Last day, `YYYY-MM-DD`. Without it: today.' }
const VALID_RANGE = { from: 'A valid date, not after `to`.', to: 'A valid date.' }
const ACCOUNT = { name_en: REQUIRED, name_ar: REQUIRED }
const CODE = 'Four digits, not used by another account, and starting with the same digit as the heading.'
const COST = {
  description: REQUIRED, account_id: 'Required, an active account with `expense` in its `uses`.', paid_from: 'Required, an active account with `payment` in its `uses`.',
}
const SUPPLIER_INVOICE = {
  supplier: REQUIRED, trn: 'Empty or 15 digits. Required when there is VAT.',
  number: 'Required. Refused when the supplier has another invoice with this number that was not refused. Suppliers are the same by their TRN, or by their name when neither has one.',
  issued_on: 'Required, not in the future.', due_on: 'Empty, or a day from `issued_on` on.', net: `${MONEY} Before VAT.`, tax_category: 'One of the tax categories.',
  vat: 'Empty for the exact rate of `issued_on`, or a decimal string that is at most AED 1.00 away from it, because suppliers round in different ways.',
  file: 'Empty, or a finished upload of this user.',
}
const ENTRY = {
  date: POSTING_DATE, description: REQUIRED, lines: 'At least two.',
  'lines.*.account_id': 'Required, an active account that is no heading and no control account.',
  'lines.*.debit': 'Empty, or a decimal string. Exactly one of `debit` and `credit` is above zero.', 'lines.*.credit': 'The same.',
}

export const accounting: ContractModule = {
  name: 'accounting',
  title: 'Accounting',
  description: 'The books of the firm: chart of accounts, journal, invoices of suppliers, office expenses, closed months and reports. Money of clients has accounts of its own and is in no figure of the firm.',
  sources: ['src/features/accounting/types.ts', 'src/features/billing/types.ts', 'src/lib/types.ts', 'contract/wire/accounting.ts', 'contract/wire/common.ts'],
  operations: [
    {
      id: 'listAccounts', method: 'get', path: '/accounting/accounts', service: ['accountingApi.accounts'], access: 'accounting.view',
      summary: 'The chart of accounts in its order, every heading before the accounts below it.',
      ok: { status: 200, list: 'Account' },
      rules: [
        '`balance` is as of today and on the normal side of the account. A heading adds up what is below it.',
        '`uses` says where an account may be chosen: a manual entry, the kind of an office expense, or what paid for one.',
        'A control account changes only through its own module: unpaid invoices, client money, VAT, salaries, fees and costs of client work.',
      ],
    },
    {
      id: 'createAccount', method: 'post', path: '/accounting/accounts', service: ['accountingApi.createAccount'], access: 'accounting.manage',
      summary: 'Adds an account, or a heading for others.',
      body: 'AccountInput', validation: { ...ACCOUNT, parent_id: 'Required, an active heading that is not for client money.', code: CODE },
      ok: { status: 201, one: 'Account' },
      rules: ['The type follows from the heading.'],
      audit: null,
    },
    {
      id: 'updateAccount', method: 'put', path: '/accounting/accounts/{id}', service: ['accountingApi.updateAccount'], access: 'accounting.manage',
      summary: 'Changes the names of an account, or its number while nothing uses it.',
      body: 'AccountInput', validation: { ...ACCOUNT, code: `${CODE} It is fixed for accounts of the system and for accounts with entries.` },
      ok: { status: 200, one: 'Account' },
      rules: ['`parent_id` and `group` are ignored: an account stays under its heading.'],
      audit: null,
    },
    {
      id: 'changeAccountStatus', method: 'post', path: '/accounting/accounts/{id}/status', service: ['accountingApi.setAccountStatus'], access: 'accounting.manage',
      summary: 'Takes an account out of use, or puts it back.',
      body: 'AccountStatusRequest', validation: { active: 'Required, true or false.' },
      errors: { 409: 'An account of the system, a heading with active accounts below it, an asset, liability or equity account with a balance, or an account below a heading that is not active.' },
      ok: { status: 200, one: 'Account' },
      rules: ['An account that is not active keeps its entries and stays in the reports. It cannot be chosen any more.'],
      audit: null,
    },
    {
      id: 'removeAccount', method: 'delete', path: '/accounting/accounts/{id}', service: ['accountingApi.removeAccount'], access: 'accounting.manage',
      summary: 'Deletes an account that nothing has used.',
      errors: { 409: 'An account of the system, one with entries or office expenses, or a heading with accounts below it.' },
      ok: { status: 204 },
      audit: null,
    },
    {
      id: 'getAccountLedger', method: 'get', path: '/accounting/accounts/{id}/ledger', service: ['accountingApi.ledger'], access: 'accounting.view', matter: NAMES,
      summary: 'The movements of one account over some days, with opening and closing balance.',
      query: RANGE, validation: VALID_RANGE,
      errors: { 404: 'Also for a heading, which has no movements of its own.' },
      ok: { status: 200, one: 'AccountLedger' },
      rules: ['Drafts are left out. A reversed entry and its reversal are both there.', 'The whole period comes in one answer, without pages.'],
    },
    {
      id: 'listJournalEntries', method: 'get', path: '/accounting/entries', service: ['accountingApi.entries'], access: 'accounting.view', matter: NAMES,
      summary: 'Journal entries, with search and filters.',
      query: {
        search: `${SEARCH} Looks in the number, the reference and the description.`, status: 'EntryStatus|`draft`, `posted` or `reversed`.', source: 'EntrySource|What the entry was made from.',
        account: 'The id of an account on one of the lines.', from: 'First day, `YYYY-MM-DD`.', to: 'Last day, `YYYY-MM-DD`.',
      },
      ok: { status: 200, page: 'JournalEntryItem', sort: ['date', 'id', 'total', 'source', 'status'], defaultSort: '-date' },
      rules: [
        'Entries of invoices, payments, credit notes, client expenses, office expenses, client money, advocate payments and payroll are worked out from those records each time. They are not stored, so the books cannot differ from the modules. Their number is `AJ-` and the number of the document.',
        'Only entries that a person typed are stored. Their numbers start with `JE-`.',
      ],
    },
    {
      id: 'previewJournalEntry', method: 'post', path: '/accounting/entries/preview', service: ['accountingApi.previewEntry'], access: 'accounting.manage',
      summary: 'Adds up the lines of an entry without saving.',
      body: 'EntryPreviewRequest',
      ok: { status: 200, one: 'EntryPreview' },
      rules: ['An amount that is not valid counts as zero, so this never answers 422. The interface never adds up money itself.'],
    },
    {
      id: 'createJournalEntry', method: 'post', path: '/accounting/entries', service: ['accountingApi.createEntry'], access: 'accounting.manage', financial: true,
      summary: 'Saves a draft entry.',
      body: 'EntryInput', validation: ENTRY,
      ok: { status: 201, one: 'JournalEntry' },
      rules: ['A draft is in no balance and no report. It may be out of balance until it is posted.'],
      audit: null,
    },
    {
      id: 'getJournalEntry', method: 'get', path: '/accounting/entries/{id}', service: ['accountingApi.entry'], access: 'accounting.view', matter: NAMES,
      summary: 'One entry with its lines.',
      ok: { status: 200, one: 'JournalEntry' },
      rules: ['`source_url` leads to the document behind an automatic entry. It is null for people who may not open that module.'],
    },
    {
      id: 'updateJournalEntry', method: 'put', path: '/accounting/entries/{id}', service: ['accountingApi.updateEntry'], access: 'accounting.manage', financial: true,
      summary: 'Changes a draft entry.',
      body: 'EntryInput', validation: ENTRY, errors: { 409: `The entry is posted, or comes from another module. ${RUNNING}` },
      ok: { status: 200, one: 'JournalEntry' }, rules: [KEPT_TEXT],
      audit: null,
    },
    {
      id: 'removeJournalEntry', method: 'delete', path: '/accounting/entries/{id}', service: ['accountingApi.removeEntry'], access: 'accounting.manage',
      summary: 'Deletes a draft entry.',
      errors: { 404: 'Also for an entry that comes from another module.', 409: 'The entry is posted.' },
      ok: { status: 204 },
      audit: null,
    },
    {
      id: 'postJournalEntry', method: 'post', path: '/accounting/entries/{id}/post', service: ['accountingApi.postEntry'], access: 'accounting.manage', financial: true,
      summary: 'Posts a draft entry. From here on it is locked.',
      validation: { date: POSTING_DATE, lines: 'Debits and credits are equal.', 'lines.*.account_id': 'Still active, and still no control account.' },
      errors: { 409: `The entry is posted, or comes from another module. ${RUNNING}` },
      ok: { status: 200, one: 'JournalEntry' },
      rules: ['Every rule of the draft is checked again, because an account or a month can close in between.', 'The person who made the draft may also post it. See the open questions.'],
      audit: null,
    },
    {
      id: 'reverseJournalEntry', method: 'post', path: '/accounting/entries/{id}/reverse', service: ['accountingApi.reverseEntry'], access: 'accounting.manage', financial: true,
      summary: 'Corrects a posted entry with a second one that turns its sides around.',
      body: 'ReverseEntryRequest', validation: { date: `${POSTING_DATE} Not before the date of the entry.`, reason: REASON },
      errors: { 409: `The entry is a draft, comes from another module, is a reversal itself, or has one already. ${RUNNING}` },
      ok: { status: 201, one: 'JournalEntry' },
      rules: ['The answer is the reversal. It is posted at once.', 'The original stays as it is and gets the status `reversed`.', 'An automatic entry is corrected in its own module, such as with a credit note.'],
      audit: null,
    },
    {
      id: 'listOfficeExpenses', method: 'get', path: '/accounting/expenses', service: ['accountingApi.expenses'], access: 'accounting.view',
      summary: 'Costs of the office itself, with search and filters. Costs paid for clients are in the billing section.',
      query: { search: `${SEARCH} Looks in the number, the payee, the reference and the description.`, status: '`recorded` or `reversed`.', account: 'The id of the account of the cost.' },
      ok: { status: 200, page: 'OfficeExpense', sort: ['date', 'payee', 'total', 'account'], defaultSort: '-date' },
    },
    {
      id: 'previewOfficeExpense', method: 'post', path: '/accounting/expenses/preview', service: ['accountingApi.previewExpense'], access: 'accounting.manage',
      summary: 'Works out the VAT and the total of an office expense without saving.',
      body: 'ExpensePreviewRequest',
      ok: { status: 200, one: 'ExpensePreview' },
      rules: ['The rate is the one of the date. Values that are not valid count as zero, so this never answers 422.', 'With `vat` the total uses that amount: a supplier may round in another way.'],
    },
    {
      id: 'createOfficeExpense', method: 'post', path: '/accounting/expenses', service: ['accountingApi.createExpense'], access: 'accounting.manage', financial: true,
      summary: 'Records an office expense and posts it.',
      body: 'OfficeExpenseRequest',
      validation: {
        date: POSTING_DATE, payee: REQUIRED, ...COST, net: `${MONEY} Before VAT.`, tax_category: 'One of the tax categories.',
        receipt: 'Empty, or a finished upload of this user.',
      },
      ok: { status: 201, one: 'OfficeExpense' },
      rules: ['The server works out the VAT with the rate of the date, and keeps that rate with the expense.'],
      effects: ['Uses up the upload.', 'The entry is in the books at once.'],
      audit: null,
    },
    {
      id: 'reverseOfficeExpense', method: 'post', path: '/accounting/expenses/{id}/reverse', service: ['accountingApi.reverseExpense'], access: 'accounting.manage', financial: true,
      summary: 'Takes an office expense back.',
      body: 'ReasonRequest', validation: { reason: REASON }, errors: { 409: `The expense has been reversed already. ${RUNNING}` },
      ok: { status: 200, one: 'OfficeExpense' },
      rules: ['The reversal is dated today. The expense and its entry stay on record.'],
      effects: ['The invoice of a supplier that was paid with it is open again.'],
      audit: null,
    },
    {
      id: 'downloadExpenseReceipt', method: 'get', path: '/accounting/expenses/{id}/receipt', service: ['accountingApi.receipt'], access: 'accounting.view',
      summary: 'The receipt of an office expense.',
      errors: { 404: 'Also when there is no receipt.', 410: 'The file is no longer stored.' },
      ok: { status: 200, file: true },
      audit: null,
    },
    {
      id: 'listSupplierInvoices', method: 'get', path: '/accounting/supplier-invoices', service: ['accountingApi.supplierInvoices'], access: 'accounting.view',
      summary: 'Invoices that came in from suppliers, with search and filters.',
      query: {
        search: `${SEARCH} Looks in both numbers, the supplier and the TRN.`, status: '`open`, `overdue`, `paid` or `refused`. `overdue` is an open one after its due date.',
      },
      ok: { status: 200, page: 'SupplierInvoice', sort: ['issued_on', 'due_on', 'supplier', 'total'], defaultSort: '-issued_on' },
      rules: ['People enter them by hand. There is no connection to a service provider that would deliver e-invoices.', 'An invoice that is not paid is in no account and no report. See the open questions.'],
    },
    {
      id: 'createSupplierInvoice', method: 'post', path: '/accounting/supplier-invoices', service: ['accountingApi.saveSupplierInvoice'], access: 'accounting.manage', financial: true,
      summary: 'Enters an invoice of a supplier.',
      body: 'SupplierInvoiceRequest', validation: SUPPLIER_INVOICE,
      ok: { status: 201, one: 'SupplierInvoice' },
      rules: ['The server keeps the tax rate of `issued_on` with the invoice.', '`vat_typed` is set when the VAT is not exactly that rate on the net amount.'],
      effects: ['Uses up the upload.'],
      audit: null,
    },
    {
      id: 'updateSupplierInvoice', method: 'put', path: '/accounting/supplier-invoices/{id}', service: ['accountingApi.saveSupplierInvoice'], access: 'accounting.manage', financial: true,
      summary: 'Changes an open invoice of a supplier.',
      body: 'SupplierInvoiceRequest', validation: SUPPLIER_INVOICE, errors: OPEN_ONLY,
      ok: { status: 200, one: 'SupplierInvoice' },
      rules: ['Without a new file the present one stays.'],
      audit: null,
    },
    {
      id: 'paySupplierInvoice', method: 'post', path: '/accounting/supplier-invoices/{id}/payment', service: ['accountingApi.paySupplierInvoice'], access: 'accounting.manage', financial: true,
      summary: 'Records the payment of the whole invoice.',
      body: 'SupplierPaymentInput', validation: { date: `${POSTING_DATE} Not before the invoice date.`, ...COST }, errors: OPEN_ONLY,
      ok: { status: 201, one: 'SupplierInvoice' },
      rules: ['It only records the payment. No money is moved.', 'There are no payments in parts.'],
      effects: ['Makes an office expense with the amounts, the tax rate and the file of the invoice. `expense_id` names it, and its entry is in the books at once.'],
      audit: null,
    },
    {
      id: 'refuseSupplierInvoice', method: 'post', path: '/accounting/supplier-invoices/{id}/refuse', service: ['accountingApi.refuseSupplierInvoice'], access: 'accounting.manage', financial: true,
      summary: 'Marks an invoice that will not be paid, such as one with a mistake.',
      body: 'ReasonRequest', validation: { reason: REASON }, errors: OPEN_ONLY,
      ok: { status: 200, one: 'SupplierInvoice' },
      rules: ['It stays on record. The supplier is not told by the system.', 'The number is free again, so a corrected invoice with the same number can be entered.'],
      audit: null,
    },
    {
      id: 'downloadSupplierInvoiceFile', method: 'get', path: '/accounting/supplier-invoices/{id}/file', service: ['accountingApi.supplierInvoiceFile'], access: 'accounting.view',
      summary: 'The file of an invoice of a supplier.',
      errors: { 404: 'Also when there is no file.', 410: 'The file is no longer stored.' },
      ok: { status: 200, file: true },
      audit: null,
    },
    {
      id: 'getAccountingPeriods', method: 'get', path: '/accounting/periods', service: ['accountingApi.periods'], access: 'accounting.view',
      summary: 'The months of the books, newest first, and who closed or reopened them.',
      ok: { status: 200, one: 'PeriodOverview' },
      rules: ['`open_from` is the first day that can be posted to. It is null while no month is closed.'],
    },
    {
      id: 'closeAccountingMonth', method: 'post', path: '/accounting/periods/close', service: ['accountingApi.closePeriod'], access: 'accounting.close',
      summary: 'Closes a month.',
      body: 'ClosePeriodRequest', validation: { month: 'Required, `YYYY-MM`, a month of the list.' },
      errors: { 409: 'It is not the month after the last closed one, it has not ended, it still has draft entries, or its payroll is not approved.' },
      ok: { status: 200, one: 'PeriodOverview' },
      rules: [
        'Nothing can be dated in a closed month any more: no entry, office expense, invoice payment, client expense, client money, payment to an advocate or payroll. Each of them answers 422 on the date or the month, and the approval of a payroll 409.',
        'A month that has no payroll at all can be closed. None can be made for it afterwards.',
      ],
      audit: 'Closed, with the person and the time (`history` of the months)',
    },
    {
      id: 'reopenAccountingMonth', method: 'post', path: '/accounting/periods/reopen', service: ['accountingApi.reopenPeriod'], access: 'accounting.close',
      summary: 'Opens the last closed month again.',
      body: 'ReopenPeriodRequest', validation: { month: REQUIRED, reason: REASON }, errors: { 409: 'It is not the last closed month.' },
      ok: { status: 200, one: 'PeriodOverview' },
      audit: 'Reopened, with the person, the time and the reason (`history` of the months)',
    },
    {
      id: 'getAccountingReport', method: 'get', path: '/accounting/reports/{name}', service: ['accountingApi.report'], access: 'accounting.view',
      summary: 'One report: trial balance, profit and loss, balance sheet, VAT summary or reconciliation.',
      params: { name: '`trial-balance`, `profit-loss`, `balance-sheet`, `vat` or `reconciliation`.' },
      query: RANGE, validation: VALID_RANGE, errors: { 404: 'There is no report with this name.' },
      ok: { status: 200, one: 'Report' },
      rules: [
        'Posted entries only. Every figure is worked out by the server.',
        'The balance sheet is as of `to`. Client money stands apart, with its own check, and is in none of the totals of the firm. The profit of the year is worked out for the calendar year.',
        'The VAT summary counts invoices and credit notes on their issue date, and input VAT from office expenses only, so the invoice of a supplier counts from the day it is paid. A tax adviser has to confirm both. Nothing is sent to an authority.',
        'The reconciliation compares the books with the other modules as they are now, whatever the dates.',
      ],
    },
  ],
}
