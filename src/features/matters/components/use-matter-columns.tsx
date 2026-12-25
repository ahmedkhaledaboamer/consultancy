import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { DataColumn } from '@/components/common/table-columns'
import { useFormat } from '@/lib/use-format'
import type { MatterListItem } from '../types'
import { ConfidentialBadge, MatterStatusBadge } from './badges'

export function useMatterColumns(): DataColumn<MatterListItem>[] {
  const { t } = useTranslation('matters')
  const format = useFormat()
  return [
    {
      id: 'title',
      enableSorting: true,
      meta: { label: t('list.matter') },
      cell: ({ row: { original: matter } }) => (
        <div className="min-w-56 whitespace-normal">
          <Link to={`/matters/${matter.id}`} className="font-medium underline-offset-4 hover:underline">
            {format.text(matter.title)}
          </Link>
          <p className="flex flex-wrap items-center gap-x-2 text-muted-foreground">
            <bdi dir="ltr">{matter.id}</bdi>
            {matter.confidential && <ConfidentialBadge />}
          </p>
        </div>
      ),
    },
    {
      id: 'client',
      enableSorting: true,
      meta: { label: t('list.client') },
      cell: ({ row: { original: matter } }) => (
        <Link to={`/clients/${matter.client.id}`} className="whitespace-normal underline-offset-4 hover:underline">
          {format.text(matter.client.name)}
        </Link>
      ),
    },
    {
      id: 'type',
      meta: { label: t('list.type') },
      cell: ({ row }) => (row.original.type ? t(`type.${row.original.type}`) : '—'),
    },
    {
      id: 'status',
      enableSorting: true,
      meta: { label: t('list.status') },
      cell: ({ row }) => <MatterStatusBadge status={row.original.status} />,
    },
    { id: 'lead', meta: { label: t('list.lead') }, cell: ({ row }) => format.text(row.original.lead.name) },
    {
      id: 'opened_on',
      enableSorting: true,
      meta: { label: t('list.openedOn') },
      cell: ({ row }) => format.date(row.original.opened_on),
    },
  ]
}
