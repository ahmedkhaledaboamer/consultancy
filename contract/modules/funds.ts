import { MASKED, MONEY, REASON, REQUIRED, SEARCH } from '../text'
import type { ContractModule } from '../types'

const VISIBLE = 'The matter must be visible to the user. Otherwise 403.'
const DECISION = {
  403: 'Also for the person who requested the movement.', 409: 'The movement has been decided. Also while a request with the same key is still running.',
}

export const funds: ContractModule = {
  name: 'funds',
  title: 'Client funds',
  description: 'Money the firm holds for its clients, kept for one matter at a time. It is never income. A posted movement is never changed or deleted, only reversed by another one.',
  sources: ['src/features/funds/types.ts', 'contract/wire/funds.ts', 'contract/wire/common.ts'],
  operations: [
    {
      id: 'getFundsSummary', method: 'get', path: '/client-funds/summary', service: ['fundsApi.summary'], access: 'client_funds.view',
      summary: 'Money held, clients with a balance, and what waits for approval.',
      ok: { status: 200, one: 'FundsSummary' },
    },
    {
      id: 'listFundBalances', method: 'get', path: '/client-funds/balances', service: ['fundsApi.balances'], access: 'client_funds.view', matter: MASKED,
      summary: 'The balance of every client with a movement, by matter.',
      query: { search: `${SEARCH} Looks in the reference and name of the client.` },
      ok: { status: 200, page: 'FundBalance', sort: ['client', 'balance'], defaultSort: '-balance' },
      rules: ['A balance is the sum of posted movements. It is not stored anywhere else.'],
    },
    {
      id: 'getFundBalance', method: 'get', path: '/client-funds/balances/{client}', service: ['fundsApi.balance'], access: 'client_funds.view', matter: MASKED,
      summary: 'The balance of one client, by matter.',
      ok: { status: 200, one: 'FundBalance' },
    },
    {
      id: 'listFundMovements', method: 'get', path: '/client-funds/movements', service: ['fundsApi.movements'], access: 'client_funds.view',
      matter: `${MASKED} Asking for a hidden matter with the filter answers 403.`,
      summary: 'Movements, with search and filters.',
      query: {
        search: `${SEARCH} Looks in the references, the invoice number and the client.`, client: 'A client id.', matter: 'A matter id.',
        type: 'MovementType|A movement type.', status: 'MovementStatus|`pending`, `posted` or `rejected`.',
      },
      ok: { status: 200, page: 'FundMovement', sort: ['date', 'client', 'amount', 'status'], defaultSort: '-date' },
    },
    {
      id: 'listPayableInvoices', method: 'get', path: '/client-funds/payable', service: ['fundsApi.payable'], access: 'client_funds.manage', matter: VISIBLE,
      summary: 'Open invoices of a matter that its client money may pay.',
      query: { matter: 'Required, a matter id.' },
      errors: { 404: 'There is no such matter.' },
      ok: { status: 200, one: 'PayableInvoices' },
    },
    {
      id: 'getFundsStatement', method: 'get', path: '/client-funds/statement', service: ['fundsApi.statement'], access: 'client_funds.view',
      matter: `With \`matter\`: ${VISIBLE} Without it, ${MASKED.charAt(0).toLowerCase()}${MASKED.slice(1)}`,
      summary: 'A statement for a client or one matter, with opening and closing balance.',
      query: {
        client: 'Required, a client id.', matter: 'A matter of this client.', from: 'First day. Without it: the first movement.', to: 'Last day. Without it: today.',
      },
      validation: { from: 'Not after `to`.' },
      errors: { 404: 'There is no such client, or the matter is not one of its matters.' },
      ok: { status: 200, one: 'FundsStatement' },
      rules: ['Posted movements only. `balance_after` runs over the movements of the statement.'],
    },
    {
      id: 'requestFundMovement', method: 'post', path: '/client-funds/movements', service: ['fundsApi.request'], access: 'client_funds.manage', financial: true,
      summary: 'Records a deposit, or asks for money to go out.',
      body: 'MovementInput',
      validation: {
        type: '`deposit`, `disbursement`, `refund` or `transfer`.', client_id: REQUIRED, matter_id: 'Required, a visible matter of the client.',
        amount: `${MONEY} Outgoing: at most the balance of the matter less pending outgoing movements. Transfer: at most the balance of the invoice.`,
        date: 'Required, not in the future and not in a closed month.', reference: REQUIRED, reason: REASON,
        invoice_id: 'Transfer: an issued invoice of the same client and the same matter.',
      },
      ok: { status: 201, one: 'FundMovement' },
      rules: ['A deposit is posted at once. Everything else waits as `pending` for a second person.', 'Money of one client, or of one matter, can never pay for another.'],
      effects: ['Outgoing: notifies everybody with `client_funds.approve` who may see the matter, except the user.'],
      audit: null,
    },
    {
      id: 'approveFundMovement', method: 'post', path: '/client-funds/movements/{id}/approve', service: ['fundsApi.approve'], access: 'client_funds.approve', financial: true,
      summary: 'Approves and posts a pending movement.',
      validation: { amount: 'The balance must still cover it, and a transfer must still fit the invoice.', invoice_id: 'Transfer: the invoice must still be open to it.' },
      errors: DECISION,
      ok: { status: 200, one: 'FundMovement' },
      rules: ['Every rule of the request is checked again.', 'The posting date is today.', 'The mock does not check here whether the matter is visible. See the open questions.'],
      effects: ['A transfer becomes a payment of the invoice. The reversal of a transfer takes that payment back with a negative one.', 'The entry is in the books, in the accounts for client money.'],
      audit: 'Paid from client funds, or Payment from client funds reversed (history of the invoice, transfers only)',
    },
    {
      id: 'rejectFundMovement', method: 'post', path: '/client-funds/movements/{id}/reject', service: ['fundsApi.reject'], access: 'client_funds.approve', financial: true,
      summary: 'Rejects a pending movement.',
      body: 'ReasonRequest', validation: { reason: REASON }, errors: DECISION,
      ok: { status: 200, one: 'FundMovement' },
      audit: null,
    },
    {
      id: 'reverseFundMovement', method: 'post', path: '/client-funds/movements/{id}/reverse', service: ['fundsApi.reverse'], access: 'client_funds.manage', financial: true,
      summary: 'Asks for a posted movement to be undone.',
      body: 'ReasonRequest', validation: { reason: `${REASON} Also carries the error when the money of a deposit is no longer there.` },
      errors: { 409: 'The movement is not posted, is a reversal itself, or has a reversal already. Also while a request with the same key is still running.' },
      ok: { status: 201, one: 'FundMovement' },
      rules: ['Creates a pending movement of type `reversal` in the other direction. A second person approves it.', 'The original stays as it is.'],
      effects: ['Notifies the people who can approve it.'],
      audit: null,
    },
  ],
}
