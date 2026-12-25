import { useTranslation } from 'react-i18next'
import { PageHeader } from '@/components/common/page-header'
import { Money } from '@/components/common/money'
import { QueryView } from '@/components/common/states'
import { UrlTabs } from '@/components/common/url-tabs'
import { Skeleton } from '@/components/ui/skeleton'
import { useCan } from '@/features/auth/hooks'
import { BalancesPanel } from '../components/balances-panel'
import { FundsBox, FundsNotice } from '../components/funds-parts'
import { MovementsPanel } from '../components/movements-panel'
import { useFundsSummary } from '../hooks'

export function FundsPage() {
  const { t } = useTranslation('funds')
  const can = useCan()
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <PageHeader title={t('title')} description={t('description')} />
      <FundsNotice />
      <Summary />
      <UrlTabs
        lists
        label={t('tabs.label')}
        tabs={[
          { key: 'balances', label: t('tabs.balances'), content: <BalancesPanel /> },
          { key: 'movements', label: t('tabs.movements'), content: <MovementsPanel /> },
          ...(can('client_funds.approve') || can('client_funds.manage')
            ? [{ key: 'approvals', label: t('tabs.approvals'), content: <MovementsPanel approvals /> }]
            : []),
        ]}
      />
    </div>
  )
}

function Summary() {
  const { t } = useTranslation('funds')
  return (
    <FundsBox label={t('summary.label')} className="p-4">
      <QueryView query={useFundsSummary()} skeleton={<Skeleton className="h-14" />}>
        {(data) => (
          <dl className="flex flex-wrap gap-x-12 gap-y-3">
            <div>
              <dt className="text-sm text-muted-foreground">{t('summary.total')}</dt>
              <dd className="text-xl font-semibold"><Money value={data.total} /></dd>
              <dd className="text-sm text-muted-foreground">{t('summary.clients', { count: data.clients })}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">{t('summary.pending')}</dt>
              <dd className="text-xl font-semibold"><Money value={data.pending.amount} /></dd>
              <dd className="text-sm text-muted-foreground">{t('summary.pendingCount', { count: data.pending.count })}</dd>
            </div>
          </dl>
        )}
      </QueryView>
    </FundsBox>
  )
}
