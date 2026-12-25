import { CLOSED_MATTER, EITHER_NAME, HIDDEN_ROWS, KEPT_TEXT, SEARCH, VISIBLE_MATTER } from '../text'
import type { ContractModule } from '../types'

const FILTERS = {
  search: `${SEARCH} Looks in the reference, the titles and the names of the client.`,
  type: 'MatterType|A matter type.', lead: 'The id of the lead lawyer.', client: 'A client id.',
}
const PARTY_FIELDS = {
  role: '`opponent` or `related_party`.', relation: 'Required for a related party.', type: '`individual` or `company`.', name_en: EITHER_NAME,
}
const CHANGED = { 409: CLOSED_MATTER }

export const matters: ContractModule = {
  name: 'matters',
  title: 'Matters',
  description: 'Matters from the draft to the closing, with their parties.',
  sources: ['src/features/matters/types.ts', 'src/lib/types.ts', 'contract/wire/matters.ts'],
  rename: { 'Partial<Record<DetailField,string>>': 'MatterDetails', Party: 'MatterParty' },
  operations: [
    {
      id: 'listMatters', method: 'get', path: '/matters', service: ['mattersApi.list'], access: 'matters.view', matter: HIDDEN_ROWS,
      summary: 'Matters, with search and filters.',
      query: { ...FILTERS, status: 'MatterStatus|A matter status.' },
      ok: { status: 200, page: 'MatterListItem', sort: ['id', 'title', 'client', 'opened_on', 'status'], defaultSort: '-opened_on' },
    },
    {
      id: 'getMatterBoard', method: 'get', path: '/matters/board', service: ['mattersApi.board'], access: 'matters.view', matter: HIDDEN_ROWS,
      summary: 'The same matters in one column for each status.',
      query: FILTERS,
      ok: { status: 200, list: 'BoardColumn' },
      rules: ['A column carries at most 50 matters. `total` is the full number.'],
    },
    {
      id: 'createMatter', method: 'post', path: '/matters', service: ['mattersApi.create'], access: 'matters.manage',
      summary: 'Creates a draft for a client. The steps of the wizard then fill it in.',
      body: 'MatterCreateRequest', validation: { client_id: 'Required, a client that is not archived.' },
      ok: { status: 201, one: 'Matter' },
      rules: ['The lead is the user if they are a lawyer, otherwise the lawyer responsible for the client.'],
      audit: 'Draft matter {id} created',
    },
    {
      id: 'getMatter', method: 'get', path: '/matters/{id}', service: ['mattersApi.get'], access: 'matters.view', matter: VISIBLE_MATTER,
      summary: 'One matter with its team, fee, parties and what still prevents its activation.',
      ok: { status: 200, one: 'Matter' },
      rules: [
        '`conflict.state` is the status of the latest check, `outdated` when the names involved have changed since, or `not_run`.',
        'A number in `outstanding` is null when the role may not see that module.',
      ],
    },
    {
      id: 'updateMatter', method: 'patch', path: '/matters/{id}', service: ['mattersApi.update'], access: 'matters.manage', matter: VISIBLE_MATTER,
      summary: 'Saves one part of a matter. Only what is sent is checked and changed.',
      body: 'MatterInput',
      validation: {
        client_id: 'A client that is not archived. Only a draft can change its client.',
        type: 'Sent together with the title, description and details. Required.',
        title_en: EITHER_NAME,
        'details.*': 'The fields of the chosen type, see `src/features/matters/fields.ts`. Once the matter has a case, `court`, `stage`, `case_number` and `claim_amount` only change on the case.',
        lead_id: 'Sent together with the team and the confidential flag. A partner or consultant.',
        'type (fee)': 'Sent as `fee`. One of the fee types. Errors of the fee come without the `fee.` prefix, such as `hourly_rate`, `cap`, `amount`, `monthly_amount`, `hours_included` and `milestones`.',
      },
      errors: CHANGED,
      ok: { status: 200, one: 'Matter' },
      rules: [
        'With `draft: true` on a draft, missing fields are accepted. What is there must still be correct. The fee must always be complete.',
        'Team members who are not lawyers, and the lead, are dropped from `team_ids`.',
        'Nothing changes when any part is not valid.', KEPT_TEXT,
      ],
      audit: 'Matter details updated (only when something changed)',
    },
    {
      id: 'changeMatterStatus', method: 'post', path: '/matters/{id}/status', service: ['mattersApi.changeStatus'], access: 'matters.manage', matter: VISIBLE_MATTER,
      summary: 'Moves a matter to another status.',
      body: 'StatusInput',
      validation: {
        status: 'One of `allowed_statuses` of the matter.',
        setup: 'To `active`, and from draft to `conflict_review`: the details, the opponent of a dispute and the fee agreement must be there.',
        conflict_check: 'To `active`: the latest conflict check must be `clear` and cover the present names.',
        client_kyc: 'To `active`: the KYC of the client must be `approved` and not expired.',
        checklist: 'To `closed`: all of `work`, `documents`, `invoices`, `funds` and `client`.',
        note: 'To `closed`: at least 10 characters after trimming.',
      },
      errors: CHANGED,
      ok: { status: 200, one: 'Matter' },
      rules: [
        'The conflict check and KYC are checked again when a matter on hold returns to `active`.',
        'Closing relies on the checklist. The mock does not refuse it because of open deadlines, invoices or client money. See the open questions.',
      ],
      audit: 'Status changed to {status}, or Matter closed',
    },
    {
      id: 'addMatterParty', method: 'post', path: '/matters/{id}/parties', service: ['mattersApi.saveParty'], access: 'matters.manage', matter: VISIBLE_MATTER,
      summary: 'Adds an opponent or a related party.',
      body: 'PartyInput', validation: PARTY_FIELDS, errors: CHANGED,
      ok: { status: 201, one: 'Matter' },
      effects: ['The clearance of an earlier conflict check becomes `outdated`.'],
      audit: 'Party added: {name}',
    },
    {
      id: 'updateMatterParty', method: 'put', path: '/matters/{id}/parties/{partyId}', service: ['mattersApi.saveParty'], access: 'matters.manage', matter: VISIBLE_MATTER,
      summary: 'Changes a party.',
      body: 'PartyInput', validation: PARTY_FIELDS, errors: CHANGED,
      ok: { status: 200, one: 'Matter' },
      effects: ['The clearance becomes `outdated` when the name or the identifier changes.'],
      audit: 'Party updated: {name}',
    },
    {
      id: 'removeMatterParty', method: 'delete', path: '/matters/{id}/parties/{partyId}', service: ['mattersApi.removeParty'], access: 'matters.manage', matter: VISIBLE_MATTER,
      summary: 'Removes a party.',
      errors: CHANGED,
      ok: { status: 204 },
      effects: ['The clearance becomes `outdated`.'],
      rules: ['The mock also removes a party that a case names as opponent. See the open questions.'],
      audit: 'Party removed: {name}',
    },
    {
      id: 'listMatterActivity', method: 'get', path: '/matters/{id}/activity', service: ['mattersApi.activity'], access: 'matters.view', matter: VISIBLE_MATTER,
      summary: 'The history of a matter, newest first.',
      ok: { status: 200, list: 'ActivityItem' },
    },
  ],
}
