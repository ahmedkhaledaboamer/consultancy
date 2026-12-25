import { useTranslation } from 'react-i18next'
import { MatterLink } from '@/components/common/matter-link'
import { Ref } from '@/components/common/money'
import type { DataColumn } from '@/components/common/table-columns'
import { useFormat } from '@/lib/use-format'
import type { TimeEntry } from '../types'
import { EntryActions, EntryAmount, EntryWork, TimeStatusBadge } from './entry-parts'

export function useEntryColumns(withMatter: boolean, actions = true): DataColumn<TimeEntry>[] {
  const { t } = useTranslation('time')
  const format = useFormat()
  return [
    {
      id: 'date', meta: { label: t('fields.date') }, enableSorting: true,
      cell: ({ row: { original } }) => <span className="grid"><span className="font-medium">{format.date(original.date)}</span><span className="text-muted-foreground"><Ref>{original.id}</Ref></span></span>,
    },
    { id: 'user', meta: { label: t('fields.person') }, enableSorting: true, cell: ({ row }) => format.text(row.original.user.name) },
    ...(withMatter
      ? [{ id: 'matter', meta: { label: t('fields.matter') }, enableSorting: false, cell: ({ row }) => <span className="whitespace-normal"><MatterLink matter={row.original.matter} /></span> } satisfies DataColumn<TimeEntry>]
      : []),
    { id: 'work', meta: { label: t('fields.work') }, enableSorting: false, cell: ({ row }) => <EntryWork entry={row.original} /> },
    { id: 'duration', meta: { label: t('fields.duration'), align: 'end' }, enableSorting: true, cell: ({ row }) => <Ref>{row.original.duration}</Ref> },
    { id: 'amount', meta: { label: t('fields.amount'), align: 'end' }, enableSorting: false, cell: ({ row }) => <EntryAmount entry={row.original} /> },
    {
      id: 'status', meta: { label: t('fields.status') }, enableSorting: true,
      cell: ({ row: { original } }) => (
        <span className="inline-flex items-center gap-1"><TimeStatusBadge status={original.status} />{actions && <EntryActions entry={original} />}</span>
      ),
    },
  ]
}
