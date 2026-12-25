import { CheckIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { ActionDialog } from '@/components/common/action-dialog'
import { ReasonDialog } from '@/components/common/reason-dialog'
import { ServerTable } from '@/components/common/server-table'
import type { DataColumn } from '@/components/common/table-columns'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { useFormat } from '@/lib/use-format'
import { useList } from '@/lib/use-list-state'
import { useApproveTime, useRejectTime, useTimeEntries } from '../hooks'
import type { TimeEntry } from '../types'
import { useEntryColumns } from './use-entry-columns'

export function ApprovalsTab() {
  const { t } = useTranslation('time')
  const format = useFormat()
  const { sort = 'date', page, set } = useList([])
  const query = useTimeEntries({ status: 'submitted', sort, page })
  const approve = useApproveTime()
  const reject = useRejectTime()
  const [selected, setSelected] = useState<string[]>([])
  const [dialog, setDialog] = useState<'approve' | { reject: TimeEntry }>()
  const columns = useEntryColumns(true, false).filter((column) => column.id !== 'status')
  const ready = (query.data?.data ?? []).filter((entry) => entry.can.approve).map((entry) => entry.id)
  // Entries that somebody else has decided meanwhile drop out of the selection.
  const chosen = selected.filter((id) => ready.includes(id))
  const allChosen = ready.length > 0 && chosen.length === ready.length

  const withDecision: DataColumn<TimeEntry>[] = [
    ...columns.map((column) =>
      column.id !== 'date' ? column : {
        ...column,
        cell: ({ row: { original } }: { row: { original: TimeEntry } }) => (
          <label className="flex items-start gap-2.5">
            {original.can.approve && (
              <Checkbox
                className="mt-0.5"
                aria-label={t('approval.select', { id: original.id })}
                checked={chosen.includes(original.id)}
                onChange={(event) => setSelected(event.target.checked ? [...chosen, original.id] : chosen.filter((id) => id !== original.id))}
              />
            )}
            <span className="grid"><span className="font-medium">{format.date(original.date)}</span><bdi dir="ltr" className="text-muted-foreground">{original.id}</bdi></span>
          </label>
        ),
      } as DataColumn<TimeEntry>),
    {
      id: 'decision', meta: { label: t('fields.status') }, enableSorting: false,
      cell: ({ row: { original } }) => original.can.approve
        ? <Button variant="outline" size="sm" aria-label={t('approval.rejectOf', { id: original.id })} onClick={() => setDialog({ reject: original })}>{t('approval.reject')}</Button>
        : <span className="text-muted-foreground">{t('approval.own')}</span>,
    },
  ]
  const close = () => setDialog(undefined)
  return (
    <section aria-label={t('tabs.approvals')} className="min-w-0 rounded-lg border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b p-3 text-sm">
        <p className="text-muted-foreground">{t('approval.description')}</p>
        {ready.length > 0 && (
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2">
              <Checkbox checked={allChosen} onChange={() => setSelected(allChosen ? [] : ready)} />
              {t('approval.selectAll')}
            </label>
            <Button disabled={chosen.length === 0} onClick={() => setDialog('approve')}><CheckIcon />{t('approval.approve', { count: chosen.length })}</Button>
          </div>
        )}
      </div>
      <ServerTable label={t('tabs.approvals')} query={query} columns={withDecision} sort={sort} empty={t('approval.empty')} onChange={set} />
      {dialog === 'approve' && (
        <ActionDialog
          title={t('approval.approveTitle')}
          description={t('approval.approveDescription')}
          confirm={t('approval.approve', { count: chosen.length })}
          facts={[{ label: t('approval.entries'), value: format.number(chosen.length) }]}
          onConfirm={async () => {
            const { count } = await approve.mutateAsync(chosen)
            setSelected([])
            toast.success(t('approval.approved', { count }))
          }}
          onClose={close}
        />
      )}
      {typeof dialog === 'object' && (
        <ReasonDialog
          title={t('approval.rejectTitle')}
          description={t('approval.rejectDescription', { name: format.text(dialog.reject.user.name) })}
          submit={t('approval.reject')}
          destructive
          onSubmit={async (reason) => {
            await reject.mutateAsync({ id: dialog.reject.id, reason })
            toast.success(t('approval.rejected'))
          }}
          onClose={close}
        />
      )}
    </section>
  )
}
