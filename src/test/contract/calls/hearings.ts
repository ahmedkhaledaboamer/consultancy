import { db } from '@/mocks/db'
import { addDays, today } from '@/mocks/db/clock'
import { as, MATTER, send } from '../harness'

const hearing = {
  case_id: 'CASE-001', date: addDays(today(), 40), time: '09:00', duration_minutes: '60', type_id: 'pleadings', court_id: 'dubai_first_instance', room: '4', video_link: '',
  advocate_id: 'ADV-001', attendee_ids: ['usr_002'], notes: 'Bring the originals', required_documents: [{ name: 'Expert report', ready: false }],
}
const slot = {
  case_id: 'CASE-001', date: hearing.date, time: '09:30', duration_minutes: '60', advocate_id: 'ADV-001', attendee_ids: ['usr_002'],
}
const outcome = {
  result: 'adjourned', decision: 'Adjourned for the reply.', actions: [{ title: 'Write the reply', assignee_id: 'usr_002', due_on: addDays(today(), 10) }],
  next_date: addDays(today(), 60), next_time: '10:00', next_type_id: '',
}

export default async function hearings() {
  await send('listHearings', { query: { from: '2020-01-01', to: '2030-12-31' } })
  await send('listHearings', { query: { consultant: 'usr_002', advocate: 'ADV-001', court: 'dubai_first_instance', case: 'CASE-001', matter: MATTER, state: 'scheduled' } })
  const { id } = await send<{ id: string }>('createHearing', { body: hearing })
  await send('findHearingClashes', { body: slot })
  await send('createHearing', { body: hearing, status: 409 })
  await send('createHearing', { body: { ...hearing, confirm_clash: true } })
  await send('updateHearing', { path: { id }, body: { ...hearing, date: addDays(today(), 41) } })
  await send('updateHearing', { path: { id }, body: { ...hearing, room: '' }, status: 422 })
  await send('recordHearingOutcome', { path: { id }, body: outcome, status: 409 })
  await send('recordHearingOutcome', { path: { id: 'HRG-003' }, body: {}, status: 422 })
  const done = await send<{ id: string; actions: { id: string }[] }>('recordHearingOutcome', { path: { id: 'HRG-002' }, body: outcome })
  await send('updateHearing', { path: { id: done.id }, body: hearing, status: 409 })
  const action = { path: { id: done.id, actionId: done.actions[0]!.id } }
  await send('createTaskFromAction', action)
  await send('createTaskFromAction', { ...action, status: 409 })
  await send('getHearing', { path: { id: done.id } })
  db.cases.find((row) => row.id === 'CASE-004')!.levels.at(-1)!.status = 'closed'
  await send('recordHearingOutcome', { path: { id: 'HRG-003' }, body: outcome, status: 409 })
  as('consultant')
  await send('listHearings')
  await send('findHearingClashes', { body: { ...slot, case_id: 'CASE-003' } })
  await send('getHearing', { path: { id }, status: 403 })
}
