import { SEARCH } from '../text'
import type { ContractModule } from '../types'

export const search: ContractModule = {
  name: 'search',
  title: 'Search',
  description: 'One search over everything the user may see.',
  sources: ['src/features/search/api.ts'],
  operations: [
    {
      id: 'search', method: 'get', path: '/search', service: ['searchApi.search'], access: 'dashboard.view',
      summary: 'Finds clients, matters, cases, hearings, deadlines, advocates, invoices, documents, tasks, employees and journal entries.',
      matter: 'A type is searched only with its own `.view` permission. Records of matters the user may not see, and confidential documents they may not open, are never found. An invoice is shown with the name of its client only, and an employee with the name only.',
      query: { q: `${SEARCH} Below 2 characters the answer is an empty list.` },
      ok: { status: 200, list: 'SearchHit' },
      rules: ['At most 5 of each type.', 'Of the journal, only entries that a person typed. Automatic entries are found through their document.'],
    },
  ],
}
