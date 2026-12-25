import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { EmptyState, QueryView } from '@/components/common/states'
import { RowsSkeleton, Widget } from '@/components/common/widget'
import { useMatters } from '../hooks'
import { MattersTable } from './matters-table'
import { useMatterColumns } from './use-matter-columns'

/** The matters tab of a client. */
export function ClientMatters({ clientId }: { clientId: string }) {
  const { t } = useTranslation('matters')
  const [sort, setSort] = useState('-opened_on')
  const [page, setPage] = useState(1)
  const query = useMatters({ client: clientId, sort, page })
  const columns = useMatterColumns().filter((column) => column.id !== 'client')
  return (
    <Widget title={t('title')}>
      <QueryView
        query={query}
        skeleton={<RowsSkeleton />}
        isEmpty={(result) => result.data.length === 0}
        empty={<EmptyState title={t('list.emptyForClient')} />}
      >
        {(result) => (
          <div className="border-t">
            <MattersTable
              result={result}
              columns={columns}
              sort={sort}
              busy={query.isPlaceholderData}
              onSortChange={setSort}
              onPageChange={setPage}
            />
          </div>
        )}
      </QueryView>
    </Widget>
  )
}
