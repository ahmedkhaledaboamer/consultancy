import { CirclePlayIcon, PencilIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { ActivityList } from '@/components/common/activity-list'
import { QueryView } from '@/components/common/states'
import { UrlTabs } from '@/components/common/url-tabs'
import { RowsSkeleton } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { useCan } from '@/features/auth/hooks'
import { MatterBilling } from '@/features/billing/components/matter-billing'
import { DocumentsPanel } from '@/features/documents/components/documents-panel'
import { MatterFunds } from '@/features/funds/components/matter-funds'
import { TasksPanel } from '@/features/tasks/components/tasks-panel'
import { EntriesPanel } from '@/features/time/components/entries-panel'
import { useFormat } from '@/lib/use-format'
import { ConfidentialBadge, MatterStatusBadge } from '../components/badges'
import { CourtTab } from '../components/court-tab'
import { OverviewTab } from '../components/overview-tab'
import { PartiesEditor } from '../components/parties-editor'
import { StatusMenu } from '../components/status-menu'
import { useStatusFlow } from '../components/use-status-flow'
import { useMatter, useMatterActivity } from '../hooks'
import type { Matter } from '../types'

export function MatterPage() {
  const id = useParams().id!
  return (
    <QueryView page query={useMatter(id)} skeleton={<RowsSkeleton />}>
      {(matter) => <MatterView key={matter.id} matter={matter} />}
    </QueryView>
  )
}

const MatterActivity = ({ id }: { id: string }) => <ActivityList query={useMatterActivity(id)} />

function MatterView({ matter }: { matter: Matter }) {
  const { t } = useTranslation('matters')
  const can = useCan()
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <MatterHeader matter={matter} />
      <UrlTabs
        label={t('tabs.label')}
        tabs={[
          { key: 'overview', label: t('tabs.overview'), content: <OverviewTab matter={matter} /> },
          { key: 'parties', label: t('tabs.parties'), content: <PartiesEditor matter={matter} /> },
          ...(can('tasks.view') ? [{ key: 'tasks', label: t('tabs.tasks'), content: <TasksPanel matterId={matter.id} /> }] : []),
          ...(can('documents.view') ? [{ key: 'documents', label: t('tabs.documents'), content: <DocumentsPanel root={{ client: matter.client.id, matter: matter.id }} /> }] : []),
          ...(can('time.view') ? [{ key: 'time', label: t('tabs.time'), content: <EntriesPanel matterId={matter.id} /> }] : []),
          ...(can('cases.view') ? [{ key: 'hearings', label: t('tabs.hearings'), content: <CourtTab matter={matter} /> }] : []),
          ...(can('billing.view') ? [{ key: 'billing', label: t('tabs.billing'), content: <MatterBilling matterId={matter.id} clientId={matter.client.id} /> }] : []),
          ...(can('client_funds.view') ? [{ key: 'funds', label: t('tabs.funds'), content: <MatterFunds clientId={matter.client.id} matterId={matter.id} /> }] : []),
          { key: 'activity', label: t('tabs.activity'), content: <MatterActivity id={matter.id} /> },
        ]}
      />
    </div>
  )
}

function MatterHeader({ matter }: { matter: Matter }) {
  const { t } = useTranslation(['matters', 'common'])
  const format = useFormat()
  const can = useCan()
  const { request, pending, dialogs } = useStatusFlow()
  const isDraft = matter.status === 'draft'
  const canActivate = matter.allowed_statuses.includes('active')
  const team = [matter.lead, ...matter.team].map((member) => format.text(member.name)).join(format.isRtl ? '، ' : ', ')
  return (
    <header className="grid gap-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground"><bdi dir="ltr">{matter.id}</bdi></p>
          <h1 className="text-2xl font-semibold text-balance">{format.text(matter.title)}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          {can('matters.manage') && matter.status !== 'closed' && (
            <Button asChild variant="outline">
              <Link to={`/matters/${matter.id}/setup${isDraft ? '' : '?step=details'}`}>
                <PencilIcon />
                {t(isDraft ? 'continueSetup' : 'common:actions.edit')}
              </Link>
            </Button>
          )}
          <StatusMenu matter={matter} disabled={pending} onSelect={(status) => request(matter, status)} />
          {canActivate && (
            <Button disabled={pending} onClick={() => request(matter, 'active')}>
              <CirclePlayIcon />
              {t(matter.status === 'on_hold' ? 'resume' : 'activate')}
            </Button>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
        <span className="flex flex-wrap gap-1.5">
          <MatterStatusBadge status={matter.status} />
          {matter.confidential && <ConfidentialBadge />}
        </span>
        <span>
          <span className="text-muted-foreground">{t('list.client')}: </span>
          <Link to={`/clients/${matter.client.id}`} className="font-medium underline-offset-4 hover:underline">
            {format.text(matter.client.name)}
          </Link>
        </span>
        <span>
          <span className="text-muted-foreground">{t('steps.team')}: </span>
          {team}
        </span>
      </div>
      {dialogs}
    </header>
  )
}
