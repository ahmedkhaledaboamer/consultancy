import { REASON, REQUIRED, SEARCH } from '../text'
import type { ContractModule } from '../types'

const RUNNING = 'Also while a request with the same key is still running.'
const OPEN_TO_BILLING =
  'None. A confidential matter appears without its title, and nothing that people typed on a line is ever shown here.'

export const einvoicing: ContractModule = {
  name: 'einvoicing',
  title: 'E-invoicing',
  description:
    'Issued invoices and credit notes as e-invoices of the UAE: what has to be sent, what was sent, and what came back. People record every step by hand, after they did it on the pages of their service provider. Nothing is sent from here, and there is no connection to a provider or to the tax authority.',
  sources: ['src/features/einvoicing/types.ts', 'src/features/billing/types.ts', 'src/lib/types.ts', 'contract/wire/einvoicing.ts'],
  operations: [
    {
      id: 'listEInvoices', method: 'get', path: '/e-invoices', service: ['eInvoicingApi.list'], access: 'billing.view', matter: OPEN_TO_BILLING,
      summary: 'Everything that was issued, with the status of its e-invoice.',
      query: {
        search: `${SEARCH} Looks in the number, the client and the reference of the provider.`,
        status: '`not_sent`, `late`, `pending`, `rejected`, `accepted` or `not_required`. `late` is whatever should have been sent by now.', kind: '`invoice` or `credit_note`.',
      },
      ok: { status: 200, page: 'EInvoiceItem', sort: ['id', 'client', 'issued_on', 'send_by', 'total'], defaultSort: '-issued_on', meta: 'EInvoiceListMeta' },
      rules: [
        'Drafts and cancelled drafts are left out.',
        '`send_by` adds the days in the settings to the supply date of an invoice (its issue date when that came first), or to `occurred_on` of a credit note. It is null once it was sent or when it need not be.',
      ],
    },
    {
      id: 'getEInvoice', method: 'get', path: '/e-invoices/{id}', service: ['eInvoicingApi.get'], access: 'billing.view', matter: OPEN_TO_BILLING,
      summary: 'One invoice or credit note the way it is sent, with every attempt.',
      errors: { 404: 'Also for an invoice that was not issued.' },
      ok: { status: 200, one: 'EInvoice' },
      rules: [
        'Until it is recorded as sent, and after a rejection, both sides show their present details, so a correction counts at once. What was recorded as sent keeps the details of that moment, and the provider it was sent through.',
        'A line says in general words what kind of work it was. What was done stays between the firm and its client, on the invoice itself.',
        'An address on the network is `0235:` and ten digits. A buyer abroad gets `0235:9900000099`, and one in the UAE without a number `0235:9900000098`.',
        '`missing` names what has to be completed before it can be sent: the address, the city, or the emirate, state or province of a side.',
        '`marks` follow from the client and the lines: a licence of a free zone, a retainer or stage payments, and a client abroad.',
      ],
    },
    {
      id: 'recordEInvoiceSent', method: 'post', path: '/e-invoices/{id}/submissions', service: ['eInvoicingApi.recordSent'], access: 'billing.manage', financial: true,
      summary: 'Records that a person sent it through the provider. Nothing is sent by this request.',
      matter: OPEN_TO_BILLING,
      body: 'SubmissionInput',
      validation: { sent_on: 'Required, not in the future, and not before the issue date or the last answer.', reference: REQUIRED },
      errors: {
        404: 'Also for an invoice that was not issued.',
        409: `It need not be sent, was sent already, or misses a detail. For a credit note also while the e-invoice of its invoice is not accepted. ${RUNNING}`,
      },
      ok: { status: 201, one: 'EInvoice' },
      effects: ['The status becomes `pending`.', 'The present details of the firm and the client are stored with the invoice or credit note, so its printed page says what was sent.'],
      audit: 'E-invoice recorded as sent ({reference}), or E-invoice of {id} recorded as sent ({reference}) (history of the invoice)',
    },
    {
      id: 'recordEInvoiceAnswer', method: 'post', path: '/e-invoices/{id}/answer', service: ['eInvoicingApi.recordAnswer'], access: 'billing.manage', financial: true,
      summary: 'Records the answer that came back for the last attempt.',
      matter: OPEN_TO_BILLING,
      body: 'AnswerInput',
      validation: {
        outcome: '`accepted` or `rejected`.', answered_on: 'Required, not in the future, and not before it was sent.', reason: `Rejection: ${REASON.toLowerCase()} Ignored otherwise.`,
      },
      errors: { 404: 'Also for an invoice that was not issued.', 409: `It was never sent, or a credit note for the invoice has been sent. ${RUNNING}` },
      ok: { status: 200, one: 'EInvoice' },
      rules: ['Sending it again corrects an answer that was recorded by mistake.', 'After a rejection it can be sent again. Every attempt stays on record.'],
      effects: ['A rejection notifies everybody with `billing.manage`, except the user.'],
      audit: 'E-invoice accepted, or E-invoice rejected (history of the invoice)',
    },
  ],
}
