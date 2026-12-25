import type { UseQueryResult } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import type { ActivityItem } from '@/lib/types'
import { useFormat } from '@/lib/use-format'
import { EmptyState, QueryView } from './states'
import { RowsSkeleton, Widget } from './widget'

export function ActivityList({ query }: { query: UseQueryResult<ActivityItem[]> }) {
  const { t } = useTranslation()
  const format = useFormat()
  return (
    <Widget title={t('activity.title')} description={t('activity.description')}>
      <QueryView
        query={query}
        skeleton={<RowsSkeleton />}
        isEmpty={(rows) => rows.length === 0}
        empty={<EmptyState title={t('activity.empty')} />}
      >
        {(rows) => (
          <ol className="divide-y border-t">
            {rows.map((item) => (
              <li key={item.id} className="flex flex-wrap justify-between gap-x-4 gap-y-0.5 px-4 py-3 text-sm">
                <p>
                  <span className="block font-medium">{format.text(item.description)}</span>
                  <span className="text-muted-foreground">{format.text(item.actor)}</span>
                </p>
                <time dateTime={item.created_at} className="text-muted-foreground">
                  {format.dateTimeFull(item.created_at)}
                </time>
              </li>
            ))}
          </ol>
        )}
      </QueryView>
    </Widget>
  )
}
