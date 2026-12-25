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
import { useClients } from '@/features/clients/hooks'
import { useFormat } from '@/lib/use-format'
import { useList } from '@/lib/use-list-state'
import { useInvoices } from '../hooks'
import { INVOICE_STATUSES, type InvoiceItem } from '../types'
import { InvoiceStatusBadge } from './badges'
import { EInvoiceLink } from './e-invoice-link'

const FILTERS = ['search', 'client', 'status'] as const

/** The invoices of the firm, of one client or of one matter. */
export function InvoicesPanel({ clientId, matterId }: { clientId?: string; matterId?: string }) {
  const { t } = useTranslation('billing')
  const can = useCan()
  const whole = !clientId && !matterId
  const { filters, sort = '-issued_on', page, filtered, set, reset } = useList(FILTERS, !whole)
  const query = useInvoices({ ...filters, client: clientId ?? filters.client, matter: matterId, sort, page })
  const columns = useInvoiceColumns({ withClient: whole, withMatter: !matterId })
  const params = new URLSearchParams({ ...(clientId && { client: clientId }), ...(matterId && { matter: matterId }) })
  return (
    <section aria-label={t('tabs.invoices')} className="min-w-0 rounded-lg border bg-card">
      <FilterBar filtered={filtered} onReset={reset}>
        <SearchBox label={t('list.search')} value={filters.search} onChange={(search) => set({ search })} />
        {whole && <ClientFilter value={filters.client} onChange={(client) => set({ client })} />}
        <FilterSelect
          label={t('fields.status')}
          all={t('list.allStatuses')}
          value={filters.status}
          options={[{ value: 'unpaid', label: t('list.unpaid') }, ...INVOICE_STATUSES.map((value) => ({ value, label: t(`status.${value}`) }))]}
          onChange={(status) => set({ status })}
        />
        <MobileSort
          value={sort}
          options={columns.filter((column) => column.enableSorting).map((column) => ({ value: column.id, label: column.meta.label }))}
          onChange={(next) => set({ sort: next })}
        />
        {can('billing.manage') && (
          <Button asChild className="ms-auto"><Link to={`/billing/invoices/new?${params}`}><PlusIcon />{t('invoice.new')}</Link></Button>
        )}
      </FilterBar>
      <ServerTable label={t('tabs.invoices')} query={query} columns={columns} sort={sort} empty={t('list.empty')} onChange={set} />
      <p className="border-t px-4 py-2.5 text-sm text-muted-foreground">{t('fields.eInvoice')}: {t('eInvoice.hint')}</p>
    </section>
  )
}

function ClientFilter({ value, onChange }: { value: string; onChange: (client: string) => void }) {
  const { t } = useTranslation('billing')
  const format = useFormat()
  const clients = useClients({ per_page: 100, sort: 'name' })
  return (
    <FilterSelect
      label={t('fields.client')}
      all={t('list.allClients')}
      value={value}
      options={(clients.data?.data ?? []).map(({ id, name }) => ({ value: id, label: format.text(name) }))}
      onChange={onChange}
      className="max-w-64"
    />
  )
}

function useInvoiceColumns({ withClient, withMatter }: { withClient: boolean; withMatter: boolean }): DataColumn<InvoiceItem>[] {
  const { t } = useTranslation('billing')
  const format = useFormat()
  return [
    {
      id: 'id', meta: { label: t('fields.number') }, enableSorting: true,
      cell: ({ row }) => <Link to={`/billing/invoices/${row.original.id}`} className="font-medium underline-offset-4 hover:underline"><Ref>{row.original.id}</Ref></Link>,
    },
    ...(withClient
      ? [{ id: 'client', meta: { label: t('fields.client') }, enableSorting: true, cell: ({ row }) => <span className="whitespace-normal">{format.text(row.original.client.name)}</span> } satisfies DataColumn<InvoiceItem>]
      : []),
    ...(withMatter
      ? [{ id: 'matter', meta: { label: t('fields.matter') }, enableSorting: false, cell: ({ row }) => <span className="whitespace-normal"><MatterLink matter={row.original.matter} /></span> } satisfies DataColumn<InvoiceItem>]
      : []),
    { id: 'issued_on', meta: { label: t('fields.issued') }, enableSorting: true, cell: ({ row }) => (row.original.issued_on ? format.date(row.original.issued_on) : '—') },
    {
      id: 'due_on', meta: { label: t('fields.due') }, enableSorting: true,
      cell: ({ row: { original } }) => original.due_on ? (
        <span className="grid">
          {format.date(original.due_on)}
          {original.status === 'overdue' && <span className="text-destructive">{t('list.late', { count: original.days_overdue })}</span>}
        </span>
      ) : '—',
    },
    { id: 'status', meta: { label: t('fields.status') }, enableSorting: true, cell: ({ row }) => <InvoiceStatusBadge status={row.original.status} /> },
    { id: 'e_invoice', meta: { label: t('fields.eInvoice') }, enableSorting: false, cell: ({ row: { original } }) => <EInvoiceLink id={original.id} status={original.e_invoice} issued={original.issued_on !== null} /> },
    { id: 'total', meta: { label: t('fields.total'), align: 'end' }, enableSorting: true, cell: ({ row }) => <Money value={row.original.total} /> },
    { id: 'balance', meta: { label: t('fields.balance'), align: 'end' }, enableSorting: true, cell: ({ row }) => <Money value={row.original.balance} /> },
  ]
}
