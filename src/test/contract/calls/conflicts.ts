import { db } from '@/mocks/db'
import { as, numbered, send } from '../harness'

const REASON = 'Checked against the file'

export default async function conflicts() {
  await send('listConflictChecks', { query: { search: 'llc', per_page: 100 } })
  await send('listConflictChecks', { query: { status: 'partner_review', matter: numbered(db.matters, '-037') } })
  await send('runConflictCheck', { body: { matter_id: numbered(db.matters, '-038') } })
  await send('runConflictCheck', { body: { matter_id: 'NOPE' }, status: 404 })
  await send('runConflictCheck', { body: { name: '', identifier: '' }, status: 422 })
  const { id } = await send<{ id: string }>('runConflictCheck', { body: { name: 'Al Noor', identifier: '' } })
  await send('getConflictCheck', { path: { id } })
  await send('decideConflictCheck', { path: { id }, body: { decision: 'maybe', reason: '' }, status: 422 })
  await send('decideConflictCheck', { path: { id }, body: { decision: 'partner_review', reason: REASON } })
  await send('decideConflictCheck', { path: { id }, body: { decision: 'clear', reason: REASON } })
  as('consultant')
  await send('runConflictCheck', { body: { name: 'Marina', identifier: '' } })
}
