import { db } from '@/mocks/db'
import { today } from '@/mocks/db/clock'
import { as, send, sendTwice } from '../harness'

const REASON = 'Agreed with the client'
const movement = {
  type: 'deposit', client_id: 'CL-1006', matter_id: 'MAT-2025-005', amount: '5000.00', date: today(), reason: 'Advance for court fees', reference: 'FT-0002', invoice_id: '',
}

export default async function funds() {
  await send('getFundsSummary')
  await send('listFundBalances', { query: { search: 'llc', sort: 'client' } })
  await send('getFundBalance', { path: { client: 'CL-1006' } })
  await send('listFundMovements', { query: { client: 'CL-1006', matter: 'MAT-2025-005', type: 'deposit', status: 'posted' } })
  await send('listFundMovements', { query: { search: 'cfm', per_page: 100 } })
  await send('listPayableInvoices', { query: { matter: 'MAT-2025-005' } })
  await send('listPayableInvoices', { query: { matter: 'NOPE' }, status: 404 })
  await send('getFundsStatement', { query: { client: 'CL-1006', matter: 'MAT-2025-005' } })
  await send('getFundsStatement', { query: { client: 'CL-1006', from: '2020-01-01', to: today() } })
  await send('getFundsStatement', { query: { client: 'NOPE' }, status: 404 })
  await send('getFundsStatement', { query: { client: 'CL-1006', from: '2030-01-02', to: '2030-01-01' }, status: 422 })
  const { id } = await sendTwice<{ id: string }>('requestFundMovement', { body: movement })
  await send('approveFundMovement', { path: { id: 'CFM-0016' }, status: 403 })
  await send('rejectFundMovement', { path: { id: 'CFM-0016' }, body: { reason: REASON }, status: 403 })
  await send('reverseFundMovement', { path: { id }, body: { reason: '' }, status: 422 })
  const undo = await send<{ id: string }>('reverseFundMovement', { path: { id }, body: { reason: REASON } })
  await send('reverseFundMovement', { path: { id }, body: { reason: REASON }, status: 409 })
  await send('requestFundMovement', { body: { ...movement, type: 'transfer', amount: '1000.00', invoice_id: 'INV-2026-0028' } })

  as('admin')
  const transfer = db.fundMovements.at(-1)!.id
  await send('approveFundMovement', { path: { id: transfer } })
  await send('approveFundMovement', { path: { id: transfer }, status: 409 })
  await send('getInvoice', { path: { id: 'INV-2026-0028' } })
  await send('rejectFundMovement', { path: { id: undo.id }, body: { reason: '' }, status: 422 })
  await send('rejectFundMovement', { path: { id: undo.id }, body: { reason: REASON } })
  await send('rejectFundMovement', { path: { id: undo.id }, body: { reason: REASON }, status: 409 })
  // The money was there when somebody asked for it, and is gone when it should be approved.
  db.fundMovements.find((row) => row.id === 'CFM-0006')!.amount = 0
  await send('approveFundMovement', { path: { id: 'CFM-0016' }, status: 422 })

  as('accountant')
  await send('listFundMovements', { query: { per_page: 100 } })
  await send('listFundBalances', { query: { per_page: 100 } })
  await send('listFundMovements', { query: { matter: 'MAT-2026-028' }, status: 403 })
}
