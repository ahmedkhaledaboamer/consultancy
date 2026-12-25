import { LayoutDashboardIcon } from 'lucide-react'
import { lazy, Suspense } from 'react'
import { useTranslation } from 'react-i18next'
import { PageHeader } from '@/components/common/page-header'
import { StateMessage } from '@/components/common/states'
import { Skeleton } from '@/components/ui/skeleton'
import { useCan, useUser } from '@/features/auth/hooks'
import { useFormat } from '@/lib/use-format'
import { DeadlinesWidget } from './components/deadlines-widget'
import { HearingsWidget } from './components/hearings-widget'
import { HrWidget } from './components/hr-widget'
import { OverdueWidget } from './components/overdue-widget'
import { SummaryTiles } from './components/summary-tiles'
import { UnbilledWidget } from './components/unbilled-widget'
import { useSummary } from './hooks'

// The chart library is as large as the rest of the page many times over, so it follows when the page is there.
const RevenueWidget = lazy(() => import('./components/revenue-widget').then((module) => ({ default: module.RevenueWidget })))

export function DashboardPage() {
  const { t } = useTranslation('dashboard')
  const format = useFormat()
  const user = useUser()
  const can = useCan()
  const { data: summary } = useSummary()
  const hasWidgets = (['matters.view', 'cases.view', 'deadlines.view', 'billing.view', 'time.view'] as const).some(can)
  // An administrator sees the staff list, but does not look after it.
  const looksAfterStaff = can('hr.view') && (can('hr.manage') || can('leave.approve'))
  const greeting = t('greeting', { name: format.text(user.name) })

  return (
    <div className="grid gap-4 lg:gap-6">
      <PageHeader
        title={t('title')}
        description={hasWidgets && summary ? `${greeting} · ${t(`scope.${summary.scope}`)}` : greeting}
      />
      {hasWidgets ? (
        <>
          <SummaryTiles />
          <div className="grid items-start gap-4 lg:gap-6 xl:grid-cols-2">
            {can('cases.view') && <HearingsWidget />}
            {can('deadlines.view') && <DeadlinesWidget />}
            {can('billing.view') && (
              <Suspense fallback={<Skeleton className="h-96 xl:col-span-2" />}>
                <RevenueWidget className="xl:col-span-2" />
              </Suspense>
            )}
            {can('billing.view') && <OverdueWidget />}
            {can('time.view') && <UnbilledWidget />}
            {looksAfterStaff && <HrWidget />}
          </div>
        </>
      ) : looksAfterStaff ? <HrWidget /> : (
        <StateMessage
          icon={LayoutDashboardIcon}
          title={t('noWidgets.title')}
          description={t('noWidgets.description')}
          className="rounded-lg border bg-card py-16"
        />
      )}
    </div>
  )
}
