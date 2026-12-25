import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { FilterBar, SearchBox } from '@/components/common/filter-bar'
import { MatterLink } from '@/components/common/matter-link'
import { Money } from '@/components/common/money'
import { ServerTable } from '@/components/common/server-table'
import type { DataColumn } from '@/components/common/table-columns'
import { useFormat } from '@/lib/use-format'
import { useList } from '@/lib/use-list-state'
import { useBalances } from '../hooks'
import type { FundBalance } from '../types'
import { FundsBox } from './funds-parts'

export function MatterBalances({ balance }: { balance: FundBalance }) {
  return (
    <ul className="grid gap-1 text-sm">
      {balance.matters.map((row) => (
        <li key={row.key} className="flex flex-wrap items-baseline justify-between gap-x-4 text-start">
          <span className="min-w-0 whitespace-normal"><MatterLink matter={row.matter} /></span>
          <Money value={row.balance} />
        </li>
      ))}
    </ul>
  )
}

export function BalancesPanel() {
  const { t } = useTranslation('funds')
  const format = useFormat()
  const { filters, sort = '-balance', page, filtered, set, reset } = useList(['search'] as const)
  const columns: DataColumn<FundBalance>[] = [
    {
      id: 'client', meta: { label: t('fields.client') }, enableSorting: true,
      cell: ({ row }) => <Link to={`/client-funds/${row.original.id}`} className="font-medium whitespace-normal underline-offset-4 hover:underline">{format.text(row.original.client.name)}</Link>,
    },
    { id: 'matters', meta: { label: t('list.matters') }, enableSorting: false, cell: ({ row }) => <MatterBalances balance={row.original} /> },
    { id: 'pending', meta: { label: t('fields.pendingOut'), align: 'end' }, enableSorting: false, cell: ({ row }) => (row.original.pending_out === '0.00' ? '—' : <Money value={row.original.pending_out} />) },
    { id: 'available', meta: { label: t('fields.available'), align: 'end' }, enableSorting: false, cell: ({ row }) => <Money value={row.original.available} /> },
    { id: 'balance', meta: { label: t('fields.balance'), align: 'end' }, enableSorting: true, cell: ({ row }) => <span className="font-semibold"><Money value={row.original.balance} /></span> },
  ]
  return (
    <FundsBox label={t('tabs.balances')}>
      <FilterBar filtered={filtered} onReset={reset}>
        <SearchBox label={t('list.searchClients')} value={filters.search} onChange={(search) => set({ search })} />
      </FilterBar>
      <ServerTable label={t('tabs.balances')} query={useBalances({ ...filters, sort, page })} columns={columns} sort={sort} empty={t('list.noBalances')} onChange={set} />
    </FundsBox>
  )
}
