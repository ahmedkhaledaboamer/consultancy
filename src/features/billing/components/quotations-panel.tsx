import { PlusIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { FilterBar, FilterSelect, MobileSort, SearchBox } from '@/components/common/filter-bar'
import { MatterLink } from '@/components/common/matter-link'
import { Money, Ref } from '@/components/common/money'
import { ServerTable } from '@/components/common/server-table'
import type { DataColumn } from '@/components/common/table-columns'
import { Button } from '@/components/ui/button'
import { useCan } from '@/features/auth/hooks'
import { useFormat } from '@/lib/use-format'
import { useList } from '@/lib/use-list-state'
import { useQuotations } from '../hooks'
import { QUOTATION_STATUSES, type QuotationItem } from '../types'
import { QuotationStatusBadge } from './badges'

const FILTERS = ['search', 'status'] as const

export function QuotationsPanel() {
  const { t } = useTranslation('billing')
  const format = useFormat()
  const can = useCan()
  const { filters, sort = '-id', page, filtered, set, reset } = useList(FILTERS)
  const query = useQuotations({ ...filters, sort, page })
  const columns: DataColumn<QuotationItem>[] = [
    {
      id: 'id', meta: { label: t('fields.number') }, enableSorting: true,
      cell: ({ row: { original } }) => (
        <span className="grid whitespace-normal">
          <Link to={`/billing/quotations/${original.id}`} className="font-medium underline-offset-4 hover:underline"><Ref>{original.id}</Ref></Link>
          {original.title && <span className="text-muted-foreground">{format.text(original.title)}</span>}
        </span>
      ),
    },
    { id: 'client', meta: { label: t('fields.client') }, enableSorting: true, cell: ({ row }) => <span className="whitespace-normal">{format.text(row.original.client.name)}</span> },
    { id: 'matter', meta: { label: t('fields.matter') }, enableSorting: false, cell: ({ row }) => <span className="whitespace-normal"><MatterLink matter={row.original.matter} /></span> },
    { id: 'created_on', meta: { label: t('fields.created') }, enableSorting: true, cell: ({ row }) => format.date(row.original.created_on) },
    { id: 'valid_until', meta: { label: t('fields.validUntil') }, enableSorting: true, cell: ({ row }) => format.date(row.original.valid_until) },
    { id: 'status', meta: { label: t('fields.status') }, enableSorting: true, cell: ({ row }) => <QuotationStatusBadge status={row.original.status} /> },
    { id: 'total', meta: { label: t('fields.total'), align: 'end' }, enableSorting: true, cell: ({ row }) => <Money value={row.original.total} /> },
  ]
  return (
    <section aria-label={t('tabs.quotations')} className="min-w-0 rounded-lg border bg-card">
      <FilterBar filtered={filtered} onReset={reset}>
        <SearchBox label={t('quotation.search')} value={filters.search} onChange={(search) => set({ search })} />
        <FilterSelect
          label={t('fields.status')}
          all={t('list.allStatuses')}
          value={filters.status}
          options={QUOTATION_STATUSES.map((value) => ({ value, label: t(`quotation.status.${value}`) }))}
          onChange={(status) => set({ status })}
        />
        <MobileSort
          value={sort}
          options={columns.filter((column) => column.enableSorting).map((column) => ({ value: column.id, label: column.meta.label }))}
          onChange={(next) => set({ sort: next })}
        />
        {can('billing.manage') && (
          <Button asChild className="ms-auto"><Link to="/billing/quotations/new"><PlusIcon />{t('quotation.new')}</Link></Button>
        )}
      </FilterBar>
      <ServerTable label={t('tabs.quotations')} query={query} columns={columns} sort={sort} empty={t('quotation.empty')} onChange={set} />
    </section>
  )
}
