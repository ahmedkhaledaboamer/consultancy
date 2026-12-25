import { ArchiveIcon, ArchiveRestoreIcon, BriefcaseBusinessIcon, PencilIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { ReasonDialog } from '@/components/common/reason-dialog'
import { Button } from '@/components/ui/button'
import { useCan } from '@/features/auth/hooks'
import { useApiErrorMessage } from '@/lib/use-form-errors'
import { useFormat } from '@/lib/use-format'
import { useArchiveClient, useRestoreClient } from '../hooks'
import type { Client } from '../types'
import { ClientStatusBadge, KycBadge, RiskBadge } from './badges'

export function ClientHeader({ client }: { client: Client }) {
  const { t } = useTranslation(['clients', 'common'])
  const format = useFormat()
  const can = useCan()
  const errorMessage = useApiErrorMessage()
  const archive = useArchiveClient(client.id)
  const restore = useRestoreClient(client.id)
  const [archiving, setArchiving] = useState(false)
  const archived = client.status === 'archived'

  return (
    <header className="grid gap-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">
            <bdi dir="ltr">{client.id}</bdi> · {t(`type.${client.type}`)}
          </p>
          <h1 className="text-2xl font-semibold text-balance">{format.text(client.name)}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          {can('clients.manage') && (
            <>
              {archived ? (
                <Button
                  variant="outline"
                  disabled={restore.isPending}
                  onClick={() =>
                    restore.mutate(undefined, {
                      onSuccess: () => toast.success(t('archive.restored')),
                      onError: (error) => toast.error(errorMessage(error)),
                    })
                  }
                >
                  <ArchiveRestoreIcon />
                  {t('archive.restore')}
                </Button>
              ) : (
                <Button variant="outline" onClick={() => setArchiving(true)}>
                  <ArchiveIcon />
                  {t('archive.action')}
                </Button>
              )}
              <Button asChild variant="outline">
                <Link to={`/clients/${client.id}/edit`}>
                  <PencilIcon />
                  {t('common:actions.edit')}
                </Link>
              </Button>
            </>
          )}
          {can('matters.manage') && !archived && (
            <Button asChild>
              <Link to={`/matters/new?client=${client.id}`}>
                <BriefcaseBusinessIcon />
                {t('newMatter')}
              </Link>
            </Button>
          )}
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <ClientStatusBadge status={client.status} />
        <KycBadge status={client.kyc_status} full />
        <RiskBadge risk={client.risk} full />
      </div>
      {client.archived && (
        <p className="rounded-lg border bg-card px-3 py-2 text-sm">
          {t('archive.note', { date: format.date(client.archived.on) })} <bdi>{format.text(client.archived.reason)}</bdi>
        </p>
      )}
      {archiving && (
        <ReasonDialog
          title={t('archive.title')}
          description={t('archive.description')}
          submit={t('archive.action')}
          onClose={() => setArchiving(false)}
          onSubmit={async (reason) => {
            await archive.mutateAsync(reason)
            toast.success(t('archive.done'))
          }}
        />
      )}
    </header>
  )
}
