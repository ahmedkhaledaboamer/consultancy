import { CLOSED_CASE, DATE, HIDDEN_ROWS, MONEY_OPTIONAL, REQUIRED, SEARCH, VISIBLE_CASE } from '../text'
import type { ContractModule } from '../types'

const CASE_FIELDS = {
  court_id: 'Required, a court that hears cases at this level.', circuit_id: 'Empty, or a circuit of the court.', type_id: 'One of the case types.',
  client_role: '`claimant` or `defendant`.', claim_amount: MONEY_OPTIONAL, opponent_ids: 'At least one opponent of the matter.',
  consultant_id: 'Required, a partner or consultant who can see the matter. Changing it needs `cases.reassign`.',
  number: 'Up to 8 digits, not used by another case at the same court in that year. May be empty while the case is being prepared.',
  year: 'Four digits, from 2000. Together with the number.',
}
const CHANGED = { 409: CLOSED_CASE }
const LICENCE = 'The licence of the advocate must not have expired.'

export const cases: ContractModule = {
  name: 'cases',
  title: 'Court cases',
  description: 'Cases of a matter with one chain of court levels, their judgments and files. Everything is typed in. There is no connection to any court system.',
  sources: ['src/features/cases/types.ts', 'src/features/advocates/types.ts', 'src/lib/types.ts', 'contract/wire/cases.ts'],
  rename: { PaymentMethod: 'AdvocatePaymentMethod' },
  operations: [
    {
      id: 'getCourtOptions', method: 'get', path: '/court-options', service: ['casesApi.options'], access: 'advocates.view',
      summary: 'Courts with their circuits, case and hearing types, trigger events and licensing authorities.',
      ok: { status: 200, one: 'CourtOptions' },
      rules: ['These lists belong to the server. The interface holds none of them.'],
    },
    {
      id: 'listCases', method: 'get', path: '/cases', service: ['casesApi.list'], access: 'cases.view', matter: HIDDEN_ROWS,
      summary: 'Cases, with search and filters.',
      query: {
        search: `${SEARCH} Looks in the references, all case numbers, the matter, client and opponents.`, court: 'A court id.', level: 'CaseLevel|A court level.', status: 'CaseStatus|A case status.',
        advocate: 'An advocate id.', consultant: 'The id of the responsible lawyer.', matter: 'A matter id.',
      },
      ok: { status: 200, page: 'CaseListItem', sort: ['case_number', 'client', 'status', 'next_hearing_at', 'id'], defaultSort: 'next_hearing_at' },
      rules: ['Court, level, status and number are those of the current level.'],
    },
    {
      id: 'listCaseMatters', method: 'get', path: '/cases/matters', service: ['casesApi.matters'], access: 'cases.manage',
      matter: 'Visible matters that are active or on hold. A consultant only gets matters they work on.',
      summary: 'Matters that can take a new case.',
      ok: { status: 200, list: 'CaseMatterOption' },
    },
    {
      id: 'createCase', method: 'post', path: '/cases', service: ['casesApi.save'], access: 'cases.manage',
      summary: 'Adds a case to a matter, with the status `preparing`.',
      body: 'CaseInput',
      validation: { matter_id: 'Required, one of the matters of `GET /cases/matters`.', level: 'One of the court levels.', ...CASE_FIELDS, advocate_id: `May be empty. ${LICENCE}` },
      ok: { status: 201, one: 'CourtCase' },
      effects: ['For the first case of a dispute: the court, stage, number and claim amount of the matter follow the case from now on.'],
      audit: 'Case added',
    },
    {
      id: 'getCase', method: 'get', path: '/cases/{id}', service: ['casesApi.get'], access: 'cases.view', matter: VISIBLE_CASE,
      summary: 'One case with its chain of levels and what the user may do next.',
      ok: { status: 200, one: 'CourtCase' },
    },
    {
      id: 'updateCase', method: 'patch', path: '/cases/{id}', service: ['casesApi.save'], access: 'cases.manage', matter: VISIBLE_CASE,
      summary: 'Changes the details of the case and of its current level.',
      body: 'CaseInput', validation: { ...CASE_FIELDS, number: `${CASE_FIELDS.number} Required once the case is filed.` }, errors: CHANGED,
      ok: { status: 200, one: 'CourtCase' },
      rules: ['`matter_id`, `level` and `advocate_id` are ignored.'],
      audit: 'Case details updated, or Case reassigned to {name}',
    },
    {
      id: 'assignCaseAdvocate', method: 'put', path: '/cases/{id}/advocate', service: ['casesApi.assignAdvocate'], access: 'cases.manage', matter: VISIBLE_CASE,
      summary: 'Assigns an advocate, or replaces the present one.',
      body: 'AssignAdvocateRequest', validation: { advocate_id: `Required. ${LICENCE}` },
      errors: { ...CHANGED, 403: 'Also when the case has an advocate and the user lacks `cases.reassign`.' },
      ok: { status: 200, one: 'CourtCase' },
      effects: ['Hearings still to come get the new advocate. Past ones keep theirs.'],
      audit: 'Advocate assigned: {name}',
    },
    {
      id: 'changeCaseStatus', method: 'post', path: '/cases/{id}/status', service: ['casesApi.changeStatus'], access: 'cases.manage', matter: VISIBLE_CASE,
      summary: 'Moves the current level to another status.',
      body: 'CaseStatusInput',
      validation: {
        status: 'One of `allowed_statuses` of the case. `judged` is only reached by recording a judgment.',
        number: 'To `filed`: required, up to 8 digits, not used by another case at the court in that year.', year: 'To `filed`: required.',
        filed_on: 'To `filed`: required, not in the future.', advocate_id: `To \`filed\`: the case needs an advocate. ${LICENCE}`,
        note: 'To `closed`: at least 10 characters after trimming.',
      },
      errors: CHANGED,
      ok: { status: 200, one: 'CourtCase' },
      audit: 'Case status changed to {status}, or Case closed: {note}',
    },
    {
      id: 'addCaseLevel', method: 'post', path: '/cases/{id}/levels', service: ['casesApi.addLevel'], access: 'cases.manage', matter: VISIBLE_CASE,
      summary: 'Takes a judged case to the next court level.',
      body: 'LevelInput', validation: { level: 'One of `next_levels` of the case.', court_id: CASE_FIELDS.court_id, circuit_id: CASE_FIELDS.circuit_id }, errors: CHANGED,
      ok: { status: 201, one: 'CourtCase' },
      rules: ['The new level starts as `preparing` without a number. The earlier levels stay as they were.'],
      audit: 'Next court level added',
    },
    {
      id: 'listJudgments', method: 'get', path: '/cases/{id}/judgments', service: ['casesApi.judgments'], access: 'cases.view', matter: VISIBLE_CASE,
      summary: 'The judgments of all levels, newest first, with suggested deadlines nobody has reviewed yet.',
      ok: { status: 200, list: 'Judgment' },
      rules: ['`document` is null when the user may not open it.'],
    },
    {
      id: 'recordJudgment', method: 'post', path: '/cases/{id}/judgments', service: ['casesApi.addJudgment'], access: 'cases.manage', matter: VISIBLE_CASE,
      summary: 'Records the judgment of the current level.',
      body: 'JudgmentRequest',
      validation: {
        issued_on: `${DATE} From the filing date to today.`, summary: REQUIRED, outcome: 'One of the judgment outcomes.', amount_awarded: MONEY_OPTIONAL,
        document: 'Empty, or a finished upload of this user.',
      },
      errors: { 409: `${CLOSED_CASE} Also when the level is not filed yet, has a judgment, or is an execution.` },
      ok: { status: 201, one: 'Judgment' },
      rules: ['`suggestions` are worked out from the deadline rules. Nothing is added until somebody reviews them.'],
      effects: ['The level becomes `judged`.', 'The file is added to the documents of the matter.'],
      audit: 'Judgment recorded in case {number}',
    },
    {
      id: 'reviewJudgmentDeadlines', method: 'post', path: '/cases/{id}/judgments/{judgmentId}/deadlines', service: ['casesApi.reviewSuggestions'], access: 'cases.manage', matter: VISIBLE_CASE,
      summary: 'Answers the deadlines suggested after a judgment.',
      body: 'ReviewSuggestionsRequest',
      errors: { 403: 'Also without `deadlines.manage`.', 409: `${CLOSED_CASE} Also when the suggestions have been reviewed.` },
      ok: { status: 201, list: 'DeadlineListItem' },
      rules: ['A rule that was not suggested is ignored. An empty list means that none applies.', 'The new deadlines are unverified and go to the lawyer responsible for the case.'],
      audit: 'Deadline added: {title} for each, or Suggested deadlines reviewed, none applies',
    },
    {
      id: 'listCaseAgreements', method: 'get', path: '/cases/{id}/agreements', service: ['casesApi.agreements'], access: 'cases.view', matter: VISIBLE_CASE,
      summary: 'Fee agreements with advocates for this case.',
      ok: { status: 200, list: 'FeeAgreementRow' },
    },
    {
      id: 'listCaseDocuments', method: 'get', path: '/cases/{id}/documents', service: ['casesApi.documents'], access: 'cases.view', matter: VISIBLE_CASE,
      summary: 'Files added through the case, newest first.',
      ok: { status: 200, list: 'AttachedFile' },
      rules: ['Files the user may not open and archived ones are left out.'],
    },
    {
      id: 'addCaseDocument', method: 'post', path: '/cases/{id}/documents', service: ['casesApi.addDocument'], access: 'cases.manage', matter: VISIBLE_CASE,
      summary: 'Files an upload as a document of the matter of the case.',
      body: 'AttachFileRequest', validation: { file: 'Required, a finished upload of this user.' }, errors: CHANGED,
      ok: { status: 201, one: 'AttachedFile' },
      audit: 'Document {id} added',
    },
    {
      id: 'listCaseActivity', method: 'get', path: '/cases/{id}/activity', service: ['casesApi.activity'], access: 'cases.view', matter: VISIBLE_CASE,
      summary: 'The history of a case, newest first.',
      ok: { status: 200, list: 'ActivityItem' },
    },
  ],
}
