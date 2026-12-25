import {
  CircleCheckIcon, CircleXIcon, EllipsisIcon, FilePenIcon, HourglassIcon, LockIcon, ReceiptTextIcon, type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { ActionDialog } from '@/components/common/action-dialog'
import { Money, Ref } from '@/components/common/money'
import { StatusBadge, type Tone } from '@/components/common/status-badge'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useCan } from '@/features/auth/hooks'
import { useApiErrorMessage } from '@/lib/use-form-errors'
import { useFormat } from '@/lib/use-format'
import { useRemoveEntry, useSubmitTime } from '../hooks'
import type { TimeEntry, TimeStatus } from '../types'
import { EntryForm } from './entry-form'

const STATUS: Record<TimeStatus, { tone: Tone; icon: LucideIcon }> = {
  draft: { tone: 'neutral', icon: FilePenIcon },
  submitted: { tone: 'warning', icon: HourglassIcon },
  approved: { tone: 'success', icon: CircleCheckIcon },
  rejected: { tone: 'danger', icon: CircleXIcon },
  billed: { tone: 'neutral', icon: ReceiptTextIcon },
}

export function TimeStatusBadge({ status }: { status: TimeStatus }) {
  const { t } = useTranslation('time')
  return <StatusBadge {...STATUS[status]}>{t(`status.${status}`)}</StatusBadge>
}

/** What was done, with the task, the reason of a rejection and the invoice it is on. */
export function EntryWork({ entry }: { entry: TimeEntry }) {
  const { t } = useTranslation('time')
  const format = useFormat()
  const can = useCan()
  return (
    <span className="grid gap-0.5 whitespace-normal">
      <span>
        {entry.description
          ? <bdi>{format.text(entry.description)}</bdi>
          : <span className="inline-flex items-center gap-1 text-muted-foreground"><LockIcon aria-hidden className="size-3.5" />{t('hidden')}</span>}
      </span>
      {entry.task && <span className="text-muted-foreground">{format.text(entry.task.title)}</span>}
      {entry.rejection && (
        <span className="text-destructive">{t('entry.rejectedBy', { name: format.text(entry.rejection.by.name), reason: format.text(entry.rejection.reason) })}</span>
      )}
      {entry.invoice_id && (
        <span className="text-muted-foreground">
          {t('entry.onInvoice')}{' '}
          {can('billing.view')
            ? <Link to={`/billing/invoices/${entry.invoice_id}`} className="text-primary underline-offset-4 hover:underline"><Ref>{entry.invoice_id}</Ref></Link>
            : <Ref>{entry.invoice_id}</Ref>}
        </span>
      )}
    </span>
  )
}

export function EntryAmount({ entry }: { entry: TimeEntry }) {
  const { t } = useTranslation('time')
  return entry.billable ? <Money value={entry.amount} /> : <span className="text-muted-foreground">{t('notBillable')}</span>
}

/** Edit, submit and delete, while the entry is a draft or was rejected. */
export function EntryActions({ entry }: { entry: TimeEntry }) {
  const { t } = useTranslation(['time', 'common'])
  const format = useFormat()
  const errorMessage = useApiErrorMessage()
  const submit = useSubmitTime()
  const remove = useRemoveEntry()
  const [dialog, setDialog] = useState<'edit' | 'remove'>()
  if (!entry.can.edit) return null
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={t('entry.actions', { id: entry.id })}><EllipsisIcon /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-40">
          <DropdownMenuItem onSelect={() => setDialog('edit')}>{t('common:actions.edit')}</DropdownMenuItem>
          {entry.can.submit && (
            <DropdownMenuItem
              onSelect={() => submit.mutate([entry.id], {
                onSuccess: () => toast.success(t('week.submitted', { count: 1 })),
                onError: (error) => toast.error(errorMessage(error)),
              })}
            >
              {t('entry.submit')}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem variant="destructive" onSelect={() => setDialog('remove')}>{t('entry.remove')}</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {dialog === 'edit' && <EntryForm entry={entry} onClose={() => setDialog(undefined)} />}
      {dialog === 'remove' && (
        <ActionDialog
          title={t('entry.removeTitle')}
          description={t('entry.removeDescription')}
          confirm={t('entry.remove')}
          destructive
          facts={[{ label: t('fields.date'), value: format.date(entry.date) }, { label: t('fields.duration'), value: <Ref>{entry.duration}</Ref> }]}
          onConfirm={async () => {
            await remove.mutateAsync(entry.id)
            toast.success(t('entry.removed'))
          }}
          onClose={() => setDialog(undefined)}
        />
      )}
    </>
  )
}
