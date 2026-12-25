import { KEPT_TEXT, MASKED, MONEY, REASON, REQUIRED, SEARCH } from '../text'
import type { ContractModule } from '../types'

const VISIBLE = 'The matter must be visible to the user. Otherwise 403.'
const FILTERED = `${MASKED} Asking for a hidden matter with the filter answers 403.`
const PLACE = { client_id: REQUIRED, matter_id: 'Required, a visible matter of the client.' }
const LINES = {
  lines: 'At least one.',
  'lines.*.description': 'Required. Also carries the error when the item is on another invoice, was billed already or appears twice.',
  'lines.*.quantity': 'A positive number. For time, expenses and agreed fees the server uses its own.',
  'lines.*.unit_price': 'A decimal string above zero. For time, expenses, milestones and retainers the server uses its own. A fixed fee may be billed in parts, up to what is left.',
  'lines.*.discount_value': 'With a discount: up to 100 percent, or up to the amount of the line.',
  'lines.*.tax_category': 'One of the tax categories in the settings.',
}
const INVOICE = {
  ...PLACE, supply_date: 'Required, `YYYY-MM-DD`.', payment_terms_days: '0 to 999.',
  payment_means: 'How the client is asked to pay: `bank_transfer`, `cheque`, `card` or `cash`.', ...LINES,
}
const QUOTATION = {
  ...PLACE, title: REQUIRED, valid_until: 'Required, today or later.', ...LINES,
  'lines.*.description': REQUIRED, 'lines.*.quantity': 'A positive number.', 'lines.*.unit_price': 'A decimal string above zero.',
}
const NOT_DRAFT = { 409: 'The invoice has been issued or cancelled. Also while a request with the same key is still running.' }
const NOT_CLOSED = 'not in a closed month'
const EXPENSE = {
  matter_id: 'Required, a visible matter.', date: `Required, not in the future and ${NOT_CLOSED}.`, description: REQUIRED, amount: MONEY, tax_category: 'One of the tax categories.',
}
const NOT_ISSUED = { 409: 'The invoice is a draft or cancelled. Also while a request with the same key is still running.' }
const WRONG_STEP = { 409: 'The quotation is not at that stage, or its validity has ended. Also while a request with the same key is still running.' }
const KEPT = 'The details of the firm and the client are stored with it. Later changes do not reach it, except while its e-invoice still has to be sent: recording that stores them again.'
const NUMBERS = 'Numbers run by year without a gap, such as `INV-2026-0001`. A cancelled draft keeps its number.'

export const billing: ContractModule = {
  name: 'billing',
  title: 'Billing',
  description: 'Invoices, payments, credit notes, quotations and expenses. Every total is calculated by the server in whole fils, with VAT rounded for each line.',
  sources: ['src/features/billing/types.ts', 'src/features/billing/api.ts', 'src/lib/types.ts', 'contract/wire/billing.ts', 'contract/wire/common.ts'],
  operations: [
    {
      id: 'getBillingSettings', method: 'get', path: '/billing/settings', service: ['billingApi.settings'], access: { any: ['billing.view', 'accounting.manage'] },
      summary: 'Tax categories, payment terms and the details of the firm that are printed on documents.',
      ok: { status: 200, one: 'BillingSettings' },
      rules: ['The rates are those of today. The date of a document can have another one.', 'The firm details are changed under Settings. `placeholder` is true while one of them is still a stand-in of the demo.'],
    },
    {
      id: 'getBillingSummary', method: 'get', path: '/billing/summary', service: ['billingApi.summary'], access: 'billing.view', matter: `With \`matter\`: ${VISIBLE}`,
      summary: 'Unbilled work, invoiced, outstanding and overdue amounts, for the firm or one matter.',
      query: { matter: 'A matter id.' },
      errors: { 404: 'There is no such matter.' },
      ok: { status: 200, one: 'BillingSummary' },
      rules: ['`invoiced` is before VAT and less credit notes. `outstanding` and `overdue` include VAT.'],
    },
    {
      id: 'listBillableItems', method: 'get', path: '/billing/billable', service: ['billingApi.billable'], access: 'billing.manage', matter: VISIBLE,
      summary: 'What can still be billed on a matter.',
      query: { matter: 'Required, a matter id.', invoice: 'The draft being edited. Its own items count as free.' },
      errors: { 404: 'There is no such matter.' },
      ok: { status: 200, list: 'BillableItem' },
      rules: [
        'Approved chargeable time and expenses that are on no other invoice, drafts included.',
        'Fixed fee: what is left of it. Milestones: each one once. Retainer: this month and the two before, each once.',
      ],
    },
    {
      id: 'previewInvoice', method: 'post', path: '/billing/preview', service: ['billingApi.preview'], access: 'billing.manage',
      matter: 'Items of a matter the user may not see are not billable, which answers 422.',
      summary: 'Works out lines and totals of an invoice, a quotation or a credit note without saving.',
      body: 'PreviewInput',
      validation: { ...LINES, lines: 'May be empty here.', 'lines.*.net': 'Credit note: up to what is left to credit on the line, before VAT.' },
      errors: { 404: 'There is no invoice `credit_invoice_id`.' },
      ok: { status: 200, one: 'Preview' },
      rules: ['The interface never adds up money. It shows these figures.', 'VAT follows the rate of `supply_date`, or of today without it. A credit note keeps the rate of the original line.'],
    },
    {
      id: 'getAgingReport', method: 'get', path: '/billing/aging', service: ['billingApi.aging'], access: 'billing.view',
      summary: 'Open balances by client and by days past the due date.',
      matter: 'All invoices count. Matters are not named.',
      ok: { status: 200, one: 'AgingReport' },
    },
    {
      id: 'listInvoices', method: 'get', path: '/billing/invoices', service: ['billingApi.invoices'], access: 'billing.view', matter: FILTERED,
      summary: 'Invoices, with search and filters.',
      query: {
        search: `${SEARCH} Looks in the number and the client.`, client: 'A client id.', matter: 'A matter id.',
        status: 'An invoice status, or `unpaid`: anything with a balance.',
      },
      ok: { status: 200, page: 'InvoiceItem', sort: ['id', 'client', 'issued_on', 'due_on', 'status', 'total', 'balance'], defaultSort: '-issued_on' },
    },
    {
      id: 'createInvoice', method: 'post', path: '/billing/invoices', service: ['billingApi.createInvoice'], access: 'billing.manage', financial: true,
      summary: 'Saves a draft invoice.',
      body: 'InvoiceInput', validation: INVOICE,
      ok: { status: 201, one: 'Invoice' },
      rules: [NUMBERS, 'VAT follows the rate of `supply_date`.', 'Time, expenses and fees on a draft are taken: no other invoice can use them.'],
      effects: ['Notifies everybody with `billing.approve` who may see the matter, except the user.'],
      audit: 'Draft created (history of the invoice)',
    },
    {
      id: 'getInvoice', method: 'get', path: '/billing/invoices/{id}', service: ['billingApi.invoice'], access: 'billing.view', matter: MASKED,
      summary: 'One invoice with lines, payments, credit notes and history.',
      ok: { status: 200, one: 'Invoice' },
      rules: [
        'The status is worked out from the balance and the due date: partially paid, paid, overdue and credited are never set by hand.',
        'An issued invoice shows the firm and the client as they are stored with it. A draft shows them as they are now.',
        '`e_invoice` is the status of its e-invoice. A draft shows what it would be if it were issued today.',
      ],
    },
    {
      id: 'updateInvoice', method: 'put', path: '/billing/invoices/{id}', service: ['billingApi.updateInvoice'], access: 'billing.manage', matter: VISIBLE, financial: true,
      summary: 'Changes a draft invoice.',
      body: 'InvoiceInput', validation: INVOICE, errors: NOT_DRAFT,
      ok: { status: 200, one: 'Invoice' }, rules: [KEPT_TEXT],
      audit: 'Draft updated (history of the invoice)',
    },
    {
      id: 'issueInvoice', method: 'post', path: '/billing/invoices/{id}/issue', service: ['billingApi.issue'], access: 'billing.approve', matter: VISIBLE, financial: true,
      summary: 'Issues a draft. From here on it is locked.',
      errors: {
        409: 'The invoice has been issued or cancelled, or a tax rate has changed for its supply date since the draft was saved. Also while a request with the same key is still running.',
        422: 'With a message and no field, when time on the invoice is no longer approved or has been billed.',
      },
      ok: { status: 200, one: 'Invoice' },
      rules: ['The issue date is today, and the due date follows from the payment terms.', 'The person who made the draft may also issue it. See the open questions.'],
      effects: [
        'The time on the invoice becomes `billed`.', KEPT, 'The entry is in the books, dated today.',
        'It needs an e-invoice, unless the client is a private person or the start date in the settings has not come. Then everybody with `billing.manage` is notified, except the user.',
        'The people of the client find it in their portal and are notified with its number, unless the matter is confidential.',
      ],
      audit: 'Invoice issued (history of the invoice)',
    },
    {
      id: 'cancelInvoice', method: 'post', path: '/billing/invoices/{id}/cancel', service: ['billingApi.cancel'], access: 'billing.manage', financial: true,
      summary: 'Cancels a draft. An issued invoice is corrected with a credit note.',
      body: 'ReasonRequest', validation: { reason: REASON }, errors: NOT_DRAFT,
      ok: { status: 200, one: 'Invoice' },
      rules: ['The number stays on record.', 'The mock does not check here whether the matter is visible. See the open questions.'],
      effects: ['Time, expenses and fees on the draft are free again.'],
      audit: 'Draft cancelled (history of the invoice)',
    },
    {
      id: 'recordInvoicePayment', method: 'post', path: '/billing/invoices/{id}/payments', service: ['billingApi.pay'], access: 'billing.manage', financial: true,
      summary: 'Records money received for an issued invoice.',
      body: 'PaymentInput',
      validation: {
        paid_on: `Required, from the issue date to today, and ${NOT_CLOSED}.`, amount: `${MONEY} At most the balance.`,
        method: '`bank_transfer`, `cheque`, `card` or `cash`. `client_funds` is refused: use a transfer in the client funds.', reference: REQUIRED,
      },
      errors: NOT_ISSUED,
      ok: { status: 201, one: 'Invoice' },
      rules: ['Each payment gets a receipt number.', 'The mock does not check here whether the matter is visible. See the open questions.'],
      effects: ['The entry is in the books, on the day of the payment.'],
      audit: 'Payment recorded (history of the invoice)',
    },
    {
      id: 'createCreditNote', method: 'post', path: '/billing/invoices/{id}/credit-notes', service: ['billingApi.credit'], access: 'billing.approve', matter: VISIBLE, financial: true,
      summary: 'Issues a credit note against an issued invoice.',
      body: 'CreditInput',
      validation: {
        kind: 'Required, one of the reasons for a credit note in the rules for e-invoices.',
        occurred_on: 'Required, the day of the change. Not in the future, and not before the supply date of the invoice or its issue date, whichever came first.',
        reason: REASON, lines: 'At least one amount.',
        'lines.*.net': 'Before VAT, up to what is left to credit on the line.',
      },
      errors: NOT_ISSUED,
      ok: { status: 201, one: 'CreditNote' },
      rules: ['VAT follows the rate of the original line. The last credit on a line takes the VAT that is left.', 'Time on a credited line stays `billed`. See the open questions.', 'When more was paid and credited than invoiced, `owed_to_client` shows it. There is no refund flow.'],
      effects: [KEPT, 'The entry is in the books, dated today.', 'It needs an e-invoice when its invoice does. Then everybody with `billing.manage` is notified, except the user.'],
      audit: 'Credit note {id} issued (history of the invoice)',
    },
    {
      id: 'getReceipt', method: 'get', path: '/billing/receipts/{id}', service: ['billingApi.receipt'], access: 'billing.view',
      summary: 'One payment as a receipt to print.',
      ok: { status: 200, one: 'Receipt' },
      rules: ['It shows the present details of the firm and the client, not those of the payment date.'],
    },
    {
      id: 'listCreditNotes', method: 'get', path: '/billing/credit-notes', service: ['billingApi.creditNotes'], access: 'billing.view', matter: MASKED,
      summary: 'Credit notes.',
      ok: { status: 200, page: 'CreditNoteItem', sort: ['id', 'issued_on', 'client', 'total'], defaultSort: '-id' },
    },
    {
      id: 'getCreditNote', method: 'get', path: '/billing/credit-notes/{id}', service: ['billingApi.creditNote'], access: 'billing.view', matter: MASKED,
      summary: 'One credit note.',
      ok: { status: 200, one: 'CreditNote' },
      rules: [
        'It shows the firm and the client as they are stored with it.',
        '`invoiced_net` and `correct_net` are the value on the invoice and the right one, which a tax credit note has to show. A later note starts from what the earlier ones left.',
      ],
    },
    {
      id: 'listQuotations', method: 'get', path: '/billing/quotations', service: ['billingApi.quotations'], access: 'billing.view', matter: MASKED,
      summary: 'Quotations, with search and a status filter.',
      query: { search: `${SEARCH} Looks in the number, client and title.`, status: 'QuotationStatus|A quotation status.' },
      ok: { status: 200, page: 'QuotationItem', sort: ['id', 'client', 'created_on', 'valid_until', 'status', 'total'], defaultSort: '-id' },
    },
    {
      id: 'createQuotation', method: 'post', path: '/billing/quotations', service: ['billingApi.createQuotation'], access: 'billing.manage', financial: true,
      summary: 'Saves a draft quotation.',
      body: 'QuotationInput', validation: QUOTATION,
      ok: { status: 201, one: 'Quotation' },
      rules: ['Every line has the kind `other`.'],
      audit: null,
    },
    {
      id: 'getQuotation', method: 'get', path: '/billing/quotations/{id}', service: ['billingApi.quotation'], access: 'billing.view', matter: MASKED,
      summary: 'One quotation.',
      ok: { status: 200, one: 'Quotation' },
      rules: ['A draft or sent quotation reads `expired` after `valid_until`.'],
    },
    {
      id: 'updateQuotation', method: 'put', path: '/billing/quotations/{id}', service: ['billingApi.updateQuotation'], access: 'billing.manage', matter: VISIBLE, financial: true,
      summary: 'Changes a draft quotation. An expired draft can get a new date.',
      body: 'QuotationInput', validation: QUOTATION, errors: WRONG_STEP,
      ok: { status: 200, one: 'Quotation' }, rules: [KEPT_TEXT],
      audit: null,
    },
    {
      id: 'sendQuotation', method: 'post', path: '/billing/quotations/{id}/send', service: ['billingApi.sendQuotation'], access: 'billing.manage', matter: VISIBLE, financial: true,
      summary: 'Marks a draft quotation as sent.',
      errors: WRONG_STEP,
      ok: { status: 200, one: 'Quotation' },
      rules: ['Only marks it. No email is sent, and the page says so.'],
      audit: null,
    },
    {
      id: 'decideQuotation', method: 'post', path: '/billing/quotations/{id}/decision', service: ['billingApi.decideQuotation'], access: 'billing.manage', matter: VISIBLE, financial: true,
      summary: 'Records the answer of the client to a sent quotation.',
      body: 'QuotationDecisionRequest', validation: { decision: '`accepted` or `declined`.' }, errors: WRONG_STEP,
      ok: { status: 200, one: 'Quotation' },
      audit: null,
    },
    {
      id: 'convertQuotation', method: 'post', path: '/billing/quotations/{id}/convert', service: ['billingApi.convertQuotation'], access: 'billing.manage', matter: VISIBLE, financial: true,
      summary: 'Makes a draft invoice from an accepted quotation. Only once.',
      errors: WRONG_STEP,
      ok: { status: 201, one: 'Invoice' },
      rules: [
        'The lines do not count towards an agreed fixed fee or milestone. See the open questions.', 'The supply date is today, and VAT is worked out again with the rates of today.',
        'The client is asked to pay by bank transfer. The draft can be changed.',
      ],
      effects: ['The quotation becomes `converted`.', 'Notifies the people who can issue the invoice.'],
      audit: 'Draft created (history of the invoice)',
    },
    {
      id: 'listExpenses', method: 'get', path: '/billing/expenses', service: ['billingApi.expenses'], access: 'billing.view', matter: FILTERED,
      summary: 'Expenses paid for clients.',
      query: { search: `${SEARCH} Looks in the reference, client and description.`, matter: 'A matter id.', status: '`unbilled`, `on_draft` or `billed`.' },
      ok: { status: 200, page: 'Expense', sort: ['date', 'client', 'amount', 'id'], defaultSort: '-date' },
    },
    {
      id: 'createExpense', method: 'post', path: '/billing/expenses', service: ['billingApi.saveExpense'], access: 'billing.manage', financial: true,
      summary: 'Records an expense.',
      body: 'ExpenseInput', validation: EXPENSE,
      ok: { status: 201, one: 'Expense' },
      effects: ['The entry is in the books, on the day of the expense.'],
      audit: null,
    },
    {
      id: 'updateExpense', method: 'put', path: '/billing/expenses/{id}', service: ['billingApi.saveExpense'], access: 'billing.manage', financial: true,
      summary: 'Changes an expense that is on no invoice.',
      matter: 'The matter must be visible to the user. Otherwise 409, as for an expense that is locked.',
      body: 'ExpenseInput',
      validation: { ...EXPENSE, date: `${EXPENSE.date} The same goes for the date it had before.` },
      errors: { 409: 'The expense is on an invoice, drafts included. Also while a request with the same key is still running.' },
      ok: { status: 200, one: 'Expense' },
      audit: null,
    },
  ],
}
