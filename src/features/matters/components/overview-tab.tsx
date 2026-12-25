import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { DetailsList } from '@/components/common/details-list'
import { EmptyState } from '@/components/common/states'
import { Widget } from '@/components/common/widget'
import { useCan } from '@/features/auth/hooks'
import { KycBadge } from '@/features/clients/components/badges'
import { useFormat } from '@/lib/use-format'
import type { Matter } from '../types'
import { FeeDetails, MatterDetails, TeamDetails } from './matter-facts'
import { RequirementsList } from './requirements-list'

export function OverviewTab({ matter }: { matter: Matter }) {
  const { t } = useTranslation('matters')
  const format = useFormat()
  const can = useCan()
  const isActive = matter.status === 'active'
  const needsAttention = matter.status !== 'closed' && (!isActive || matter.activation.some((requirement) => !requirement.met))
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      {matter.closed && (
        <Widget title={t('overview.closed')} className="lg:col-span-2">
          <DetailsList
            items={[
              { label: t('overview.closedOn'), value: format.dateTimeFull(matter.closed.at) },
              { label: t('overview.closedBy'), value: format.text(matter.closed.by.name) },
              { label: t('close.note'), value: <bdi>{format.text(matter.closed.note)}</bdi>, wide: true },
            ]}
          />
        </Widget>
      )}
      {needsAttention && (
        <Widget
          title={t(isActive ? 'activation.attention' : 'activation.title')}
          description={t(isActive ? 'activation.attentionHint' : 'activation.description')}
          className="lg:col-span-2"
        >
          <RequirementsList matter={matter} />
        </Widget>
      )}
      <Widget title={t('steps.details')}>
        <MatterDetails matter={matter} />
      </Widget>
      <div className="grid gap-4">
        <Widget title={t('list.client')}>
          <DetailsList
            items={[
              {
                label: t('overview.name'),
                value: (
                  <Link to={`/clients/${matter.client.id}`} className="text-primary underline-offset-4 hover:underline">
                    {format.text(matter.client.name)}
                  </Link>
                ),
              },
              { label: t('overview.kyc'), value: <KycBadge status={matter.client_kyc} /> },
              {
                label: t('steps.conflict'),
                value: matter.conflict.check_id && can('conflicts.view') ? (
                  <Link to={`/conflicts/${matter.conflict.check_id}`} className="text-primary underline-offset-4 hover:underline">
                    {t(`conflictState.${matter.conflict.state}`)}
                  </Link>
                ) : t(`conflictState.${matter.conflict.state}`),
                wide: true,
              },
            ]}
          />
        </Widget>
        <Widget title={t('steps.team')}>
          <TeamDetails matter={matter} />
        </Widget>
        <Widget title={t('steps.fees')}>
          {matter.fee ? <FeeDetails fee={matter.fee} /> : <EmptyState title={t('fee.none')} />}
        </Widget>
      </div>
    </div>
  )
}
