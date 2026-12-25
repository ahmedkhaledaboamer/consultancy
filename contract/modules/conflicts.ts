import { REASON, SEARCH } from '../text'
import type { ContractModule } from '../types'

const VISIBLE_CHECK = 'A check of a matter follows the matter: 403 when the user may not see it. A check of a free name is open to everybody with the permission.'

export const conflicts: ContractModule = {
  name: 'conflicts',
  title: 'Conflict checks',
  description: 'Compares names and identifiers with clients, the people behind them, opponents and related parties of every matter.',
  sources: ['src/features/conflicts/types.ts', 'contract/wire/conflicts.ts'],
  operations: [
    {
      id: 'listConflictChecks', method: 'get', path: '/conflict-checks', service: ['conflictsApi.list'], access: 'conflicts.view', matter: VISIBLE_CHECK.replace('403', 'left out'),
      summary: 'Checks that were run, newest first.',
      query: { search: `${SEARCH} Looks in the reference and the names and identifiers checked.`, status: 'CheckStatus|A check status.', matter: 'A matter id.' },
      ok: { status: 200, page: 'ConflictCheckListItem', sort: ['created_at'], defaultSort: '-created_at' },
    },
    {
      id: 'runConflictCheck', method: 'post', path: '/conflict-checks', service: ['conflictsApi.run'], access: 'conflicts.run', matter: VISIBLE_CHECK,
      summary: 'Runs a check for one name, or for everybody involved in a matter.',
      body: 'RunCheckInput',
      validation: { name: 'Without `matter_id`: at least 2 characters, unless `identifier` has at least 4.' },
      errors: { 404: 'There is no matter with this `matter_id`.' },
      ok: { status: 201, one: 'ConflictCheck' },
      rules: [
        'With `matter_id` the names are the client, its beneficial owners and every party. A matter never matches its own parties, nor its client against itself.',
        'Scores: 100 is `exact` (also any equal identifier), from 80 `strong`, from 60 `possible`. Lower scores are dropped. At most 20 matches, best first.',
        'The comparison works across Arabic and Latin spellings. The scoring has to be rebuilt on the server from `src/mocks/text.ts` and `src/mocks/matching.ts`.',
        'The name and relation of a match are null when it is known only through matters the user may not see.',
        'The result is a snapshot. Later changes to the matter make the clearance `outdated`.',
      ],
      audit: 'Conflict check run (only for a check of a matter)',
    },
    {
      id: 'getConflictCheck', method: 'get', path: '/conflict-checks/{id}', service: ['conflictsApi.get'], access: 'conflicts.view', matter: VISIBLE_CHECK,
      summary: 'One check with its matches and decisions.',
      ok: { status: 200, one: 'ConflictCheck' },
    },
    {
      id: 'decideConflictCheck', method: 'post', path: '/conflict-checks/{id}/decision', service: ['conflictsApi.decide'], access: 'conflicts.run', matter: VISIBLE_CHECK,
      summary: 'Records the decision on a check.',
      body: 'ConflictDecisionRequest',
      validation: { decision: 'One of `allowed_decisions` of the check.', reason: REASON },
      ok: { status: 200, one: 'ConflictCheck' },
      rules: [
        'Open check: clear, conflict or partner review. Somebody who may not see every matter in the matches can only refer it to a partner.',
        'Check in partner review: clear or conflict, only with `conflicts.approve`.',
        'A check that is `clear` or `conflict` is settled. Run a new one to change the outcome.',
      ],
      audit: 'Conflict check cleared, Conflict of interest found, or Conflict check sent for partner review (only for a check of a matter)',
    },
  ],
}
