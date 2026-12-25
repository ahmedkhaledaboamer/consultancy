import { PlusIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { FilterBar, FilterSelect, MobileSort, SearchBox } from '@/components/common/filter-bar'
import { Money, Ref } from '@/components/common/money'
import { ServerTable } from '@/components/common/server-table'
import type { DataColumn } from '@/components/common/table-columns'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useCan } from '@/features/auth/hooks'
import { useFormat } from '@/lib/use-format'
import { useList } from '@/lib/use-list-state'
import { useEntries } from '../hooks'
import { ENTRY_SOURCES, ENTRY_STATUSES, type JournalEntryItem } from '../types'
import { useAccountOptions } from '../use-accounts'
import { EntryStatusBadge } from './badges'

const FILTERS = ['search', 'status', 'source', 'account', 'from', 'to'] as const

export function JournalPanel() {
  const { t } = useTranslation('accounting')
  const format = useFormat()
  const can = useCan()
  const { filters, sort = '-date', page, filtered, set, reset } = useList(FILTERS)
  const query = useEntries({ ...filters, sort, page })
  const accounts = useAccountOptions()
  const columns: DataColumn<JournalEntryItem>[] = [
    {
      id: 'id', meta: { label: t('fields.number') }, enableSorting: true,
      cell: ({ row: { original } }) => (
        <span className="grid whitespace-normal">
          <Link to={`/accounting/entries/${original.id}`} className="font-medium text-primary underline-offset-4 hover:underline"><Ref>{original.id}</Ref></Link>
          <bdi>{format.text(original.description)}</bdi>
        </span>
      ),
    },
    { id: 'date', meta: { label: t('fields.date') }, enableSorting: true, cell: ({ row }) => format.date(row.original.date) },
    { id: 'source', meta: { label: t('fields.source') }, enableSorting: true, cell: ({ row }) => t(`source.${row.original.source}`) },
    { id: 'reference', meta: { label: t('fields.reference') }, enableSorting: false, cell: ({ row }) => (row.original.reference ? <Ref>{row.original.reference}</Ref> : '—') },
    { id: 'status', meta: { label: t('fields.status') }, enableSorting: true, cell: ({ row }) => <EntryStatusBadge status={row.original.status} /> },
    { id: 'total', meta: { label: t('fields.total'), align: 'end' }, enableSorting: true, cell: ({ row }) => <Money value={row.original.total} /> },
  ]
  return (
    <section aria-label={t('tabs.journal')} className="min-w-0 rounded-lg border bg-card">
      <FilterBar filtered={filtered} onReset={reset}>
        <SearchBox label={t('journal.search')} value={filters.search} onChange={(search) => set({ search })} />
        <FilterSelect label={t('fields.status')} all={t('journal.allStatuses')} value={filters.status} options={ENTRY_STATUSES.map((value) => ({ value, label: t(`status.${value}`) }))} onChange={(status) => set({ status })} />
        <FilterSelect label={t('fields.source')} all={t('journal.allSources')} value={filters.source} options={ENTRY_SOURCES.map((value) => ({ value, label: t(`source.${value}`) }))} onChange={(source) => set({ source })} />
        <FilterSelect label={t('fields.account')} all={t('journal.allAccounts')} value={filters.account} options={accounts} onChange={(account) => set({ account })} className="max-w-56" />
        {(['from', 'to'] as const).map((key) => (
          <label key={key} className="flex items-center gap-1.5 text-sm text-muted-foreground">
            {t(`fields.${key}`)}
            <Input type="date" dir="ltr" value={filters[key]} onChange={(event) => set({ [key]: event.target.value })} className="w-36 text-foreground" />
          </label>
        ))}
        <MobileSort value={sort} options={columns.filter((column) => column.enableSorting).map((column) => ({ value: column.id, label: column.meta.label }))} onChange={(next) => set({ sort: next })} />
        {can('accounting.manage') && <Button asChild className="ms-auto"><Link to="/accounting/entries/new"><PlusIcon />{t('journal.new')}</Link></Button>}
      </FilterBar>
      <ServerTable label={t('tabs.journal')} query={query} columns={columns} sort={sort} empty={t('journal.empty')} onChange={set} />
    </section>
  )
}
