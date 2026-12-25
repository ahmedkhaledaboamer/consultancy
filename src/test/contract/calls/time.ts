import { db } from '@/mocks/db'
import { today } from '@/mocks/db/clock'
import { as, HIDDEN_MATTER, MATTER, numbered, send } from '../harness'

const REASON = 'Please add more detail'
const entry = { matter_id: MATTER, task_id: '', date: today(), duration: '1:30', description: 'Read the file', billable: true }

export default async function time() {
  await send('getTimer')
  await send('stopTimer', { status: 404 })
  const work = { matter_id: MATTER, task_id: 'TSK-0001', description: 'Read the file', billable: true }
  await send('startTimer', { body: work })
  await send('getTimer')
  await send('startTimer', { body: work, status: 409 })
  await send('startTimer', { body: { ...work, replace: true } })
  await send('stopTimer')
  await send('startTimer', { body: work })
  await send('discardTimer')
  await send('getTimeWeek', { query: { date: today() } })
  await send('getTimeRate', { query: { matter: MATTER } })
  await send('getTimeRate', { query: { matter: 'NOPE' }, status: 404 })
  await send('listTimePeople')
  await send('listTimeEntries', { query: { status: 'unbilled', matter: MATTER, from: '2020-01-01', to: today(), sort: 'user' } })
  await send('listTimeEntries', { query: { user: 'usr_003', billable: '1', search: 'draft', per_page: 100 } })
  const { id } = await send<{ id: string }>('createTimeEntry', { body: entry })
  await send('updateTimeEntry', { path: { id }, body: { ...entry, duration: '2:00' } })
  await send('updateTimeEntry', { path: { id }, body: { ...entry, duration: '30:00' }, status: 422 })
  const spare = await send<{ id: string }>('createTimeEntry', { body: entry })
  await send('deleteTimeEntry', { path: { id: spare.id } })
  await send('submitTime', { body: { ids: [] }, status: 404 })
  await send('submitTime', { body: { ids: [id] } })
  await send('submitTime', { body: { ids: [id] }, status: 409 })
  await send('updateTimeEntry', { path: { id }, body: entry, status: 409 })
  await send('deleteTimeEntry', { path: { id }, status: 409 })
  await send('approveTime', { body: { ids: [id] }, status: 403 })
  await send('approveTime', { body: { ids: ['NOPE'] }, status: 404 })
  await send('rejectTime', { path: { id }, body: { reason: REASON }, status: 403 })
  as('consultant')
  await send('updateTimeEntry', { path: { id }, body: entry, status: 403 })
  await send('startTimer', { body: { ...work, task_id: '', matter_id: numbered(db.matters, '-009'), description: '' } })
  const silent = await send<{ id: string }>('stopTimer')
  await send('submitTime', { body: { ids: [silent.id] }, status: 422 })
  await send('listTimeEntries', { query: { matter: HIDDEN_MATTER }, status: 403 })
  as('admin')
  await send('rejectTime', { path: { id }, body: { reason: '' }, status: 422 })
  await send('rejectTime', { path: { id }, body: { reason: REASON } })
  await send('rejectTime', { path: { id }, body: { reason: REASON }, status: 409 })
  await send('approveTime', { body: { ids: ['TIME-0003', 'TIME-0005'] } })
  await send('approveTime', { body: { ids: ['TIME-0003'] }, status: 409 })
  as('accountant')
  await send('listTimeEntries', { query: { per_page: 100 } })
}
