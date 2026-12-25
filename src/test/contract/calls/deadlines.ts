import { addDays, today } from '@/mocks/db/clock'
import { as, send, upload } from '../harness'

const REASON = 'The judgment was served later'
const deadline = {
  case_id: 'CASE-001', title: 'File the reply', rule_id: '', trigger: 'Order of the court', trigger_on: today(), start_on: addDays(today(), 1), due_on: addDays(today(), 15),
  responsible_id: 'usr_002',
}
const rule = {
  title_en: 'Sample rule', title_ar: 'قاعدة تجريبية', event_id: 'claim_served', court_type_id: 'any', days: '7', legal_reference: 'Sample, to be replaced',
  effective_from: '2026-01-01', effective_to: '',
}

export default async function deadlines() {
  await send('listDeadlines', { query: { status: 'open', urgency: 'later', verification: 'verified', search: 'dl', sort: 'title' } })
  await send('listDeadlines', { query: { responsible: 'usr_002', case: 'CASE-001', matter: 'MAT-2025-005', per_page: 50 } })
  const [first] = await send<{ rule: { id: string } }[]>('previewDeadlines', { body: { case_id: 'CASE-001', trigger_on: today() } })
  await send('createDeadline', { body: { ...deadline, title: '', trigger: '', start_on: '', due_on: '', rule_id: first!.rule.id } })
  const { id } = await send<{ id: string }>('createDeadline', { body: deadline })
  const at = { path: { id } }
  await send('getDeadline', at)
  await send('verifyDeadline', at)
  await send('verifyDeadline', { ...at, status: 409 })
  await send('changeDeadlineDates', { ...at, body: { start_on: deadline.start_on, due_on: addDays(today(), 20), reason: REASON } })
  await send('changeDeadlineDates', { ...at, body: { start_on: '', due_on: '', reason: '' }, status: 422 })
  await send('recalculateDeadline', { path: { id: 'DL-002' }, body: { start_on: today() } })
  await send('recalculateDeadline', { ...at, body: { start_on: today() }, status: 422 })
  await send('reassignDeadline', { ...at, body: { responsible_id: 'usr_003' } })
  await send('reassignDeadline', { ...at, body: { responsible_id: '' }, status: 422 })
  await send('completeDeadline', { ...at, body: { note: '', proof: null }, status: 422 })
  await send('completeDeadline', { ...at, body: { note: 'Filed today', proof: await upload() } })
  await send('recalculateDeadline', { ...at, body: { start_on: today() }, status: 409 })
  await send('changeDeadlineDates', { ...at, body: {}, status: 409 })
  await send('reassignDeadline', { ...at, body: {}, status: 409 })
  await send('completeDeadline', { ...at, body: {}, status: 409 })
  await send('getDeadline', at)

  await send('listDeadlineRules')
  const saved = await send<{ id: string }>('createDeadlineRule', { body: rule })
  await send('updateDeadlineRule', { path: { id: saved.id }, body: { ...rule, days: '9' } })
  await send('updateDeadlineRule', { path: { id: saved.id }, body: { ...rule, days: '0' }, status: 422 })
  as('consultant')
  await send('listDeadlines', { query: { per_page: 100 } })
  await send('getDeadline', { path: { id: 'DL-003' }, status: 403 })
}
