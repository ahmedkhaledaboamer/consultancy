import { today } from '@/mocks/db/clock'
import { as, send, upload } from '../harness'

const NOTE = 'The dispute was settled'
const YEAR = today().slice(0, 4)
const fields = {
  court_id: 'dubai_first_instance', circuit_id: 'commercial_1', type_id: 'commercial', client_role: 'claimant', number: '', year: '', claim_amount: '50000.00',
  opponent_ids: ['PTY-003'], opposing_counsel: 'Sample Counsel', consultant_id: 'usr_002',
}

export default async function cases() {
  await send('getCourtOptions')
  await send('listCases', { query: { search: 'dubai', court: 'dubai_first_instance', level: 'first_instance', status: 'ongoing', sort: 'client' } })
  await send('listCases', { query: { advocate: 'ADV-001', consultant: 'usr_002', matter: 'MAT-2025-005', per_page: 50 } })
  await send('listCaseMatters')
  const { id } = await send<{ id: string }>('createCase', { body: { ...fields, matter_id: 'MAT-2025-005', level: 'first_instance', advocate_id: '' } })
  const at = { path: { id } }
  await send('updateCase', { ...at, body: { ...fields, circuit_id: 'commercial_2' } })
  await send('updateCase', { ...at, body: { ...fields, type_id: '' }, status: 422 })
  await send('recordJudgment', { ...at, body: { issued_on: today(), summary: 'Early', outcome: 'won', amount_awarded: '', document: null }, status: 409 })
  await send('changeCaseStatus', { ...at, body: { status: 'filed', number: '7001', year: YEAR, filed_on: today() }, status: 422 })
  await send('assignCaseAdvocate', { ...at, body: { advocate_id: 'ADV-005' }, status: 422 })
  await send('assignCaseAdvocate', { ...at, body: { advocate_id: 'ADV-001' } })
  await send('changeCaseStatus', { ...at, body: { status: 'filed', number: '7001', year: YEAR, filed_on: today() } })
  await send('addCaseLevel', { ...at, body: { level: 'appeal', court_id: 'dubai_appeal', circuit_id: '' }, status: 422 })
  await send('addCaseDocument', { ...at, body: { file: await upload() } })
  await send('addCaseDocument', { ...at, body: { file: 'NOPE' }, status: 422 })
  await send('listCaseDocuments', at)
  const judgment = { issued_on: today(), summary: 'The claim was accepted in part.', outcome: 'partial', amount_awarded: '30000.00', document: await upload('judgment.pdf') }
  await send('recordJudgment', { ...at, body: { ...judgment, summary: '' }, status: 422 })
  const { id: judgmentId, suggestions } = await send<{ id: string; suggestions: { rule: { id: string } }[] }>('recordJudgment', { ...at, body: judgment })
  await send('listJudgments', at)
  const review = { path: { id, judgmentId }, body: { rule_ids: suggestions.map(({ rule }) => rule.id) } }
  await send('reviewJudgmentDeadlines', review)
  await send('reviewJudgmentDeadlines', { ...review, status: 409 })
  await send('addCaseLevel', { ...at, body: { level: 'appeal', court_id: 'dubai_appeal', circuit_id: 'commercial_1' } })
  await send('getCase', at)
  await send('listCaseActivity', at)
  await send('listCaseAgreements', { path: { id: 'CASE-001' } })
  await send('changeCaseStatus', { ...at, body: { status: 'closed', note: NOTE } })
  for (const [operation, body] of [
    ['updateCase', fields], ['assignCaseAdvocate', { advocate_id: 'ADV-002' }], ['changeCaseStatus', { status: 'filed' }], ['addCaseLevel', {}], ['addCaseDocument', {}],
  ] as const) await send(operation, { ...at, body, status: 409 })

  as('consultant')
  await send('listCases', { query: { per_page: 100 } })
  await send('getCase', { path: { id: 'CASE-001' }, status: 403 })
  await send('assignCaseAdvocate', { path: { id: 'CASE-003' }, body: { advocate_id: 'ADV-006' }, status: 403 })
}
