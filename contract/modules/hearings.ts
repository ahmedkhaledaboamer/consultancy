import { CLOSED_CASE, DATE, HIDDEN_ROWS, REQUIRED, VISIBLE_CASE } from '../text'
import type { ContractModule } from '../types'

const FIELDS = {
  date: DATE, time: 'Required, `HH:MM`, Dubai time.', duration_minutes: '30, 60, 90, 120 or 180.', type_id: 'One of the hearing types.', court_id: 'One of the courts.',
  room: 'Required unless there is a video link.', video_link: 'Empty, or a link that starts with `https://`.',
  advocate_id: 'Required. An advocate whose licence has expired is only accepted when they are already on the case or the hearing.',
  attendee_ids: 'Partners and consultants who can see the matter.',
}
const CLASH = 'Somebody is busy at that time and `confirm_clash` is not true.'

export const hearings: ContractModule = {
  name: 'hearings',
  title: 'Hearings',
  description: 'The court calendar, outcomes and the actions that follow. Dates and times are Dubai time.',
  sources: ['src/features/hearings/types.ts'],
  operations: [
    {
      id: 'listHearings', method: 'get', path: '/hearings', service: ['hearingsApi.list'], access: 'cases.view', matter: HIDDEN_ROWS,
      summary: 'Hearings in a range of dates, in order of time. Without pages, because a calendar shows them all.',
      query: {
        from: 'First day, `YYYY-MM-DD`.', to: 'Last day, `YYYY-MM-DD`.', consultant: 'Responsible for the case or attending.', advocate: 'An advocate id.',
        court: 'A court id.', case: 'A case id.', matter: 'A matter id.', state: 'HearingState|A hearing state. `needs_update`: over, and without an outcome.',
      },
      ok: { status: 200, list: 'HearingListItem' },
      rules: ['Nothing limits the range in the mock. The backend should set a limit.'],
    },
    {
      id: 'findHearingClashes', method: 'post', path: '/hearings/clashes', service: ['hearingsApi.clashes'], access: 'cases.manage',
      matter: 'The other hearing is null when the user may not see it. They only learn that the person is busy.',
      summary: 'Who is already busy at a time. Nothing is saved.',
      body: 'ClashQuery',
      ok: { status: 200, list: 'Clash' },
      rules: ['An incomplete form, or a case the user may not see, gets an empty list.', 'Without `advocate_id` the advocate of the case is checked. The responsible lawyer and everybody attending are always checked.'],
    },
    {
      id: 'createHearing', method: 'post', path: '/hearings', service: ['hearingsApi.save'], access: 'cases.manage',
      summary: 'Adds a hearing to a case.',
      matter: 'The case must be visible to the user. Otherwise 422 on `case_id`.',
      body: 'HearingInput', validation: { case_id: 'Required, a case that is filed, ongoing or reserved for judgment.', ...FIELDS }, errors: { 409: CLASH },
      ok: { status: 201, one: 'Hearing' },
      audit: 'Hearing scheduled for {time}',
    },
    {
      id: 'getHearing', method: 'get', path: '/hearings/{id}', service: ['hearingsApi.get'], access: 'cases.view', matter: VISIBLE_CASE,
      summary: 'One hearing with its outcome, actions and links to the one before and after.',
      ok: { status: 200, one: 'Hearing' },
    },
    {
      id: 'updateHearing', method: 'put', path: '/hearings/{id}', service: ['hearingsApi.save'], access: 'cases.manage', matter: VISIBLE_CASE,
      summary: 'Changes a hearing without an outcome. Its case stays the same.',
      body: 'HearingInput', validation: FIELDS, errors: { 409: `${CLASH} Also when the outcome is recorded, or the case is closed.` },
      ok: { status: 200, one: 'Hearing' },
      audit: 'Hearing moved to {time}, or Hearing details updated',
    },
    {
      id: 'recordHearingOutcome', method: 'post', path: '/hearings/{id}/outcome', service: ['hearingsApi.recordOutcome'], access: 'cases.manage', matter: VISIBLE_CASE,
      summary: 'Records what happened, what has to be done, and the next hearing.',
      body: 'OutcomeInput',
      validation: {
        result: '`heard`, `adjourned`, `reserved` or `judgment`.', decision: REQUIRED, 'actions.*.title': REQUIRED,
        'actions.*.assignee_id': 'Required, a partner or consultant who can see the matter.', 'actions.*.due_on': DATE,
        next_date: 'Required when adjourned, or when a time is given. After this hearing.', next_time: 'Required together with the date.', next_type_id: 'Empty, or one of the hearing types.',
      },
      errors: { 409: `The hearing has not started, or its outcome is recorded. ${CLOSED_CASE} ${CLASH}` },
      ok: { status: 200, one: 'Hearing' },
      rules: ['With the result `judgment` no next hearing is created.', 'The outcome cannot be changed later.'],
      effects: ['A next date creates a linked hearing with the same court, people and documents. The original stays.', 'The case becomes `reserved`, or goes back to `ongoing`, when that fits the result.'],
      audit: 'Hearing outcome recorded, and Next hearing on {time}',
    },
    {
      id: 'createTaskFromAction', method: 'post', path: '/hearings/{id}/actions/{actionId}/task', service: ['hearingsApi.createTask'], access: 'cases.manage', matter: VISIBLE_CASE,
      summary: 'Turns a required action into a task.',
      errors: { 409: `${CLOSED_CASE} Also when the action has a task, or its person can no longer be given tasks on the matter.` },
      ok: { status: 201, one: 'Hearing' },
      effects: ['Notifies the assignee, unless that is the user.'],
      audit: 'Task {id} created',
    },
  ],
}
