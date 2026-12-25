import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { EmptyState, QueryView } from '@/components/common/states'
import { RowsSkeleton, Widget } from '@/components/common/widget'
import { HearingList } from '@/features/hearings/components/hearing-list'
import { useHearings } from '../hooks'

export function HearingsWidget() {
  const { t } = useTranslation(['dashboard', 'common'])
  return (
    <Widget
      title={t('hearings.title')}
      description={t('hearings.description')}
      action={<ViewAll to="/hearings" label={t('hearings.title')} />}
    >
      <QueryView
        query={useHearings()}
        skeleton={<RowsSkeleton />}
        isEmpty={(rows) => rows.length === 0}
        empty={<EmptyState title={t('hearings.empty')} />}
      >
        {(rows) => <HearingList hearings={rows} />}
      </QueryView>
    </Widget>
  )
}

export function ViewAll({ to, label }: { to: string; label: string }) {
  const { t } = useTranslation()
  return (
    <Link to={to} aria-label={`${t('actions.viewAll')}: ${label}`} className="shrink-0 text-sm text-primary underline-offset-4 hover:underline">
      {t('actions.viewAll')}
    </Link>
  )
}
