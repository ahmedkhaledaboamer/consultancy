import { DATE, HIDDEN_ROWS, REASON, REQUIRED, SEARCH } from '../text'
import type { ContractModule } from '../types'

const VISIBLE =
  'The matter must be visible to the user. The user must also be responsible for the deadline or be able to see its case. Otherwise 403.'
const DONE = 'The deadline is completed, or its matter is closed.'
const RESPONSIBLE = 'Required, a partner or consultant who can see the matter.'
const DUE = 'Required, on or after `start_on`.'
const RULE_FIELDS = {
  title_en: REQUIRED, title_ar: REQUIRED, event_id: 'One of the trigger events.', court_type_id: 'One of the court types.', days: 'A whole number from 1 to 3650.',
  legal_reference: REQUIRED, effective_from: DATE, effective_to: 'Empty, or on or after `effective_from`.',
}

export const deadlines: ContractModule = {
  name: 'deadlines',
  title: 'Legal deadlines',
  description: 'Deadlines and the table of rules they come from. Only the server works out a date. The periods in the mock are examples that a lawyer has to replace.',
  sources: ['src/features/deadlines/types.ts', 'contract/wire/deadlines.ts'],
  operations: [
    {
      id: 'listDeadlines', method: 'get', path: '/deadlines', service: ['deadlinesApi.list'], access: 'deadlines.view', matter: HIDDEN_ROWS,
      summary: 'Deadlines, with search and filters.',
      query: {
        search: `${SEARCH} Looks in the reference, title, case number and matter.`, status: 'DeadlineStatus|`open` or `completed`.', urgency: 'Urgency|An urgency.', verification: 'Verification|`verified` or `unverified`.',
        responsible: 'A user id.', case: 'A case id.', matter: 'A matter id.',
      },
      ok: { status: 200, page: 'DeadlineListItem', sort: ['due_on', 'title', 'start_on', 'verification', 'urgency'], defaultSort: 'due_on' },
      rules: ['`due_on` puts open deadlines before completed ones.'],
    },
    {
      id: 'previewDeadlines', method: 'post', path: '/deadlines/preview', service: ['deadlinesApi.preview'], access: 'deadlines.manage',
      matter: 'The case must be visible to the user. Otherwise 422 on `case_id`.',
      summary: 'What each rule would give for an event on a date. Nothing is saved.',
      body: 'DeadlinePreviewRequest', validation: { case_id: REQUIRED, trigger_on: DATE },
      ok: { status: 200, list: 'DeadlineSuggestion' },
      rules: ['Rules in force on that date, for the type of court of the current level or for any court.', 'How the mock counts is written in BACKEND-HANDOFF.md. A lawyer has to confirm it.'],
    },
    {
      id: 'createDeadline', method: 'post', path: '/deadlines', service: ['deadlinesApi.create'], access: 'deadlines.manage',
      matter: 'The case must be visible to the user. Otherwise 422 on `case_id`.',
      summary: 'Adds a deadline, from a rule or with dates set by the court.',
      body: 'DeadlineInput',
      validation: {
        case_id: 'Required, a case that is not closed.', trigger_on: DATE, responsible_id: RESPONSIBLE, rule_id: 'Empty, or a rule that applies to the court on that date.',
        title: 'Required without a rule.', trigger: 'Required without a rule.', start_on: 'Required without a rule.', due_on: `Without a rule: ${DUE.charAt(0).toLowerCase()}${DUE.slice(1)}`,
      },
      ok: { status: 201, one: 'Deadline' },
      rules: ['With a rule, the dates sent by the client are ignored and worked out again.', 'The rule is copied into the deadline, so later changes to the table do not change it.', 'A new deadline is `unverified`.'],
      audit: 'Deadline added: {title}, and an event in the history of the deadline',
    },
    {
      id: 'getDeadline', method: 'get', path: '/deadlines/{id}', service: ['deadlinesApi.get'], access: 'deadlines.view', matter: VISIBLE,
      summary: 'One deadline with its history.',
      ok: { status: 200, one: 'Deadline' },
    },
    {
      id: 'verifyDeadline', method: 'post', path: '/deadlines/{id}/verify', service: ['deadlinesApi.verify'], access: 'deadlines.verify', matter: VISIBLE,
      summary: 'A lawyer confirms the dates.',
      errors: { 409: `${DONE} Also when it is verified already.` },
      ok: { status: 200, one: 'Deadline' },
      rules: ['Only partners and consultants have this permission. An administrator does not.', 'The person who added the deadline may also verify it. See the open questions.'],
      audit: 'Deadline verified: {title}, and an event in the history of the deadline',
    },
    {
      id: 'recalculateDeadline', method: 'post', path: '/deadlines/{id}/recalculate', service: ['deadlinesApi.recalculate'], access: 'deadlines.manage', matter: VISIBLE,
      summary: 'The due date that the rule of the deadline gives for another start. Nothing is saved.',
      body: 'RecalculateRequest', validation: { start_on: `${DATE} The deadline must come from a rule.` }, errors: { 409: DONE },
      ok: { status: 200, one: 'RecalculatedDates' },
      rules: ['Uses the number of days that was copied into the deadline.'],
    },
    {
      id: 'changeDeadlineDates', method: 'post', path: '/deadlines/{id}/dates', service: ['deadlinesApi.changeDates'], access: 'deadlines.manage', matter: VISIBLE,
      summary: 'Changes the dates, with a reason.',
      body: 'DatesInput', validation: { start_on: DATE, due_on: `${DUE} At least one date must change.`, reason: REASON }, errors: { 409: DONE },
      ok: { status: 200, one: 'Deadline' },
      effects: ['The deadline becomes `unverified` again.', 'A new series of alerts starts for the new date.'],
      audit: 'Deadline dates changed: {title}, and an event with both pairs of dates in the history of the deadline',
    },
    {
      id: 'reassignDeadline', method: 'post', path: '/deadlines/{id}/responsible', service: ['deadlinesApi.reassign'], access: 'cases.reassign', matter: VISIBLE,
      summary: 'Gives the deadline to another lawyer.',
      body: 'ResponsibleRequest', validation: { responsible_id: RESPONSIBLE }, errors: { 409: DONE },
      ok: { status: 200, one: 'Deadline' },
      audit: 'An event in the history of the deadline',
    },
    {
      id: 'completeDeadline', method: 'post', path: '/deadlines/{id}/complete', service: ['deadlinesApi.complete'], access: 'deadlines.manage', matter: VISIBLE,
      summary: 'Marks the deadline as done, with a note or proof.',
      body: 'CompletionRequest', validation: { note: 'Required without proof.', proof: 'Empty, or a finished upload of this user.' }, errors: { 409: DONE },
      ok: { status: 200, one: 'Deadline' },
      rules: ['There is no way back.'],
      effects: ['Ends the alerts.', 'The proof is added to the documents of the matter.'],
      audit: 'Deadline completed: {title}, and an event in the history of the deadline',
    },
    {
      id: 'listDeadlineRules', method: 'get', path: '/deadline-rules', service: ['deadlinesApi.rules'], access: 'deadline_rules.manage',
      summary: 'The table of rules: in force, future, ended.',
      ok: { status: 200, list: 'DeadlineRule' },
    },
    {
      id: 'createDeadlineRule', method: 'post', path: '/deadline-rules', service: ['deadlinesApi.saveRule'], access: 'deadline_rules.manage',
      summary: 'Adds a rule.',
      body: 'RuleInput', validation: RULE_FIELDS,
      ok: { status: 201, one: 'DeadlineRule' },
      audit: null,
    },
    {
      id: 'updateDeadlineRule', method: 'put', path: '/deadline-rules/{id}', service: ['deadlinesApi.saveRule'], access: 'deadline_rules.manage',
      summary: 'Changes a rule. Existing deadlines keep the rule as it was.',
      body: 'RuleInput', validation: RULE_FIELDS,
      ok: { status: 200, one: 'DeadlineRule' },
      rules: ['The table keeps no history of the change. The backend has to.'],
      audit: null,
    },
  ],
}
