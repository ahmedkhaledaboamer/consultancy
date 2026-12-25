import { useTranslation } from 'react-i18next'
import { EmptyState, QueryView } from '@/components/common/states'
import { RowsSkeleton, Widget } from '@/components/common/widget'
import { DeadlineList } from '@/features/deadlines/components/deadline-list'
import { useDeadlines } from '../hooks'
import { ViewAll } from './hearings-widget'

export function DeadlinesWidget() {
  const { t } = useTranslation('dashboard')
  return (
    <Widget
      title={t('deadlines.title')}
      description={t('deadlines.description')}
      action={<ViewAll to="/deadlines" label={t('deadlines.title')} />}
    >
      <QueryView
        query={useDeadlines()}
        skeleton={<RowsSkeleton />}
        isEmpty={(rows) => rows.length === 0}
        empty={<EmptyState title={t('deadlines.empty')} />}
      >
        {(rows) => <DeadlineList deadlines={rows} showMatter />}
      </QueryView>
    </Widget>
  )
}
