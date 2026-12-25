import { KEPT_TEXT, REASON, SEARCH } from '../text'
import type { ContractModule } from '../types'

const WORK = {
  matter_id: 'Required, a visible matter with the status `active` or `on_hold`.', task_id: 'Empty, or a visible task of the matter.',
}
const ENTRY = {
  ...WORK, date: 'Required, `YYYY-MM-DD`, not in the future.', duration: 'Required, such as `1:30` or `1.5`, up to 24 hours.', description: 'Required.',
}
const OWN = 'Only the person who worked. Anybody else gets 403.'
const LOCKED = { 409: 'The entry is submitted, approved or billed.' }

export const time: ContractModule = {
  name: 'time',
  title: 'Time',
  description: 'A timer, the week grid, the time entries and their approval.',
  sources: ['src/features/time/types.ts', 'src/lib/types.ts', 'contract/wire/time.ts', 'contract/wire/common.ts'],
  operations: [
    {
      id: 'getTimer', method: 'get', path: '/timer', service: ['timeApi.timer'], access: 'time.record',
      summary: 'The running timer of the user, or null.',
      ok: { status: 200, one: 'Timer', nullable: true },
      rules: ['`elapsed_seconds` is counted by the server, so a wrong clock on the device does no harm.'],
    },
    {
      id: 'startTimer', method: 'post', path: '/timer', service: ['timeApi.startTimer'], access: 'time.record',
      summary: 'Starts a timer.',
      body: 'TimerInput', validation: WORK,
      errors: { 409: 'A timer is already running and `replace` is not true.' },
      ok: { status: 201, one: 'Timer' },
      effects: ['With `replace: true` the running timer is stopped and saved as a draft entry first.'],
      audit: null,
    },
    {
      id: 'stopTimer', method: 'post', path: '/timer/stop', service: ['timeApi.stopTimer'], access: 'time.record',
      summary: 'Stops the timer and saves the time as a draft entry.',
      errors: { 404: 'No timer is running.' },
      ok: { status: 201, one: 'TimeEntry' },
      rules: ['A started minute counts as a whole one. An entry has at least 1 minute and at most 24 hours.', 'The entry is dated on the day the timer started, Dubai time.'],
      audit: null,
    },
    {
      id: 'discardTimer', method: 'delete', path: '/timer', service: ['timeApi.discardTimer'], access: 'time.record',
      summary: 'Drops the running timer without saving anything.',
      ok: { status: 204 },
      audit: null,
    },
    {
      id: 'getTimeWeek', method: 'get', path: '/time-entries/week', service: ['timeApi.week'], access: 'time.record',
      summary: 'The week of the user, Monday to Sunday, by matter and task.',
      query: { date: 'Any day of the week, `YYYY-MM-DD`. Anything else means today.' },
      ok: { status: 200, one: 'WeekView' },
      rules: ['`draft_ids` are the entries of the week that can be submitted: drafts and rejected ones.'],
    },
    {
      id: 'getTimeRate', method: 'get', path: '/time-entries/rate', service: ['timeApi.rate'], access: 'time.record',
      matter: 'The matter must be visible to the user. Otherwise 404.',
      summary: 'The hourly rate that an entry on this matter would get.',
      query: { matter: 'Required, a matter id.' },
      errors: { 404: 'There is no such matter, or it is not visible.' },
      ok: { status: 200, one: 'Rate' },
      rules: ['An hourly fee agreement sets the rate. Otherwise it is the standard rate of the person.'],
    },
    {
      id: 'listTimePeople', method: 'get', path: '/time-entries/people', service: ['timeApi.people'], access: 'time.view_all',
      summary: 'Everybody who has recorded time, for the filter.',
      ok: { status: 200, list: 'Person' },
    },
    {
      id: 'listTimeEntries', method: 'get', path: '/time-entries', service: ['timeApi.list'], access: 'time.view',
      summary: 'Time entries, with totals.',
      matter: 'Without `time.view_all` only one’s own time. Entries of a confidential matter stay in the list for people who bill, without the matter, task and description. Asking for such a matter with the filter answers 403.',
      query: {
        search: `${SEARCH} Looks in the references, the matter and the description.`, matter: 'A matter id.', user: 'A user id.',
        status: 'A time status, or `unbilled`: chargeable and not billed.', billable: '`1` or `0`.', from: 'First day, `YYYY-MM-DD`.', to: 'Last day, `YYYY-MM-DD`.',
      },
      ok: { status: 200, page: 'TimeEntry', sort: ['date', 'user', 'status', 'duration'], defaultSort: '-date', meta: 'TimeListMeta' },
      rules: ['`amount` is hours times rate, rounded to the fils on the server.'],
    },
    {
      id: 'createTimeEntry', method: 'post', path: '/time-entries', service: ['timeApi.create'], access: 'time.record',
      summary: 'Adds a draft entry for the user.',
      body: 'TimeInput', validation: ENTRY,
      ok: { status: 201, one: 'TimeEntry' },
      rules: ['The server sets the rate.'],
      audit: null,
    },
    {
      id: 'updateTimeEntry', method: 'put', path: '/time-entries/{id}', service: ['timeApi.update'], access: 'time.record', matter: OWN,
      summary: 'Changes a draft or rejected entry.',
      body: 'TimeInput', validation: ENTRY, errors: LOCKED,
      ok: { status: 200, one: 'TimeEntry' },
      effects: ['The entry becomes a draft and gets the present rate.'], rules: [KEPT_TEXT],
      audit: null,
    },
    {
      id: 'deleteTimeEntry', method: 'delete', path: '/time-entries/{id}', service: ['timeApi.remove'], access: 'time.record', matter: OWN,
      summary: 'Deletes a draft or rejected entry.',
      errors: LOCKED,
      ok: { status: 204 },
      audit: null,
    },
    {
      id: 'submitTime', method: 'post', path: '/time-entries/submit', service: ['timeApi.submit'], access: 'time.record',
      matter: 'Only one’s own entries. Any other id answers 404 for the whole request.',
      summary: 'Sends entries for approval. All or none.',
      body: 'TimeIdsRequest', validation: { ids: 'Every entry needs a description.' },
      errors: { 404: 'The list is empty, or an id is unknown or belongs to somebody else.', 409: 'One of the entries is submitted, approved or billed.' },
      ok: { status: 200, one: 'TimeCount' },
      effects: ['Notifies everybody with `time.approve` except the user.'],
      audit: null,
    },
    {
      id: 'approveTime', method: 'post', path: '/time-entries/approve', service: ['timeApi.approve'], access: 'time.approve',
      summary: 'Approves submitted entries. All or none.',
      body: 'TimeIdsRequest',
      errors: { 403: 'Also when one of the entries is the user’s own.', 404: 'The list is empty, or an id is unknown.', 409: 'One of the entries is not submitted.' },
      ok: { status: 200, one: 'TimeCount' },
      effects: ['Approved chargeable time can be put on an invoice.'],
      audit: null,
    },
    {
      id: 'rejectTime', method: 'post', path: '/time-entries/{id}/reject', service: ['timeApi.reject'], access: 'time.approve',
      summary: 'Sends an entry back with a reason.',
      body: 'ReasonRequest', validation: { reason: REASON },
      errors: { 403: 'Also when the entry is the user’s own.', 409: 'The entry is not submitted.' },
      ok: { status: 200, one: 'TimeEntry' },
      effects: ['Notifies the person who recorded the time.'],
      audit: null,
    },
  ],
}
