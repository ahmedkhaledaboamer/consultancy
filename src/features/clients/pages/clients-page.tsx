import { Building2Icon, PlusIcon, UserIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { ColumnMenu, DataTable, Pagination } from '@/components/common/data-table'
import { FilterBar, FilterSelect, MobileSort, SearchBox } from '@/components/common/filter-bar'
import { PageHeader } from '@/components/common/page-header'
import { EmptyState, QueryView } from '@/components/common/states'
import { useColumnVisibility, type DataColumn } from '@/components/common/table-columns'
import { RowsSkeleton } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { useCan } from '@/features/auth/hooks'
import { useFormat } from '@/lib/use-format'
import { useListParams } from '@/lib/use-list-params'
import { ClientStatusBadge, KycBadge, RiskBadge } from '../components/badges'
import { useClients, useConsultants } from '../hooks'
import { CLIENT_STATUSES, CLIENT_TYPES, RISK_LEVELS, type ClientListItem } from '../types'

const FILTERS = ['search', 'type', 'status', 'risk', 'consultant'] as const

export function ClientsPage() {
  const { t } = useTranslation(['clients', 'common'])
  const format = useFormat()
  const can = useCan()
  const { filters, sort = 'name', page, filtered, set, reset } = useListParams(FILTERS)
  const [visibility, setVisibility] = useColumnVisibility('erp.clients.columns', { email: false, created_on: false })
  const query = useClients({ ...filters, sort, page })
  const consultants = useConsultants()

  const columns: DataColumn<ClientListItem>[] = [
    {
      id: 'name',
      enableSorting: true,
      enableHiding: false,
      meta: { label: t('list.name') },
      cell: ({ row: { original: client } }) => {
        const Icon = client.type === 'company' ? Building2Icon : UserIcon
        return (
          <div className="flex min-w-48 items-start gap-2.5 whitespace-normal">
            <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <div>
              <Link to={`/clients/${client.id}`} className="font-medium underline-offset-4 hover:underline">
                {format.text(client.name)}
              </Link>
              <bdi dir="ltr" className="block text-muted-foreground rtl:text-right">{client.id}</bdi>
            </div>
          </div>
        )
      },
    },
    { id: 'type', meta: { label: t('list.type') }, cell: ({ row }) => t(`type.${row.original.type}`) },
    { id: 'status', meta: { label: t('list.status') }, cell: ({ row }) => <ClientStatusBadge status={row.original.status} /> },
    { id: 'risk', enableSorting: true, meta: { label: t('list.risk') }, cell: ({ row }) => <RiskBadge risk={row.original.risk} /> },
    { id: 'kyc', meta: { label: t('list.kyc') }, cell: ({ row }) => <KycBadge status={row.original.kyc_status} /> },
    { id: 'consultant', meta: { label: t('list.consultant') }, cell: ({ row }) => format.text(row.original.consultant.name) },
    { id: 'phone', meta: { label: t('list.phone') }, cell: ({ row }) => <bdi dir="ltr">{row.original.phone}</bdi> },
    { id: 'email', meta: { label: t('list.email') }, cell: ({ row }) => <bdi dir="ltr">{row.original.email}</bdi> },
    {
      id: 'open_matters',
      enableSorting: true,
      meta: { label: t('list.openMatters'), align: 'end' },
      cell: ({ row }) => format.number(row.original.open_matters),
    },
    {
      id: 'created_on',
      enableSorting: true,
      meta: { label: t('list.createdOn') },
      cell: ({ row }) => format.date(row.original.created_on),
    },
  ]

  return (
    <div className="grid gap-4 lg:gap-6">
      <PageHeader
        title={t('title')}
        description={t('description')}
        actions={
          can('clients.manage') && (
            <Button asChild>
              <Link to="/clients/new">
                <PlusIcon />
                {t('new')}
              </Link>
            </Button>
          )
        }
      />
      <section aria-label={t('title')} className="min-w-0 rounded-lg border bg-card">
        <FilterBar filtered={filtered} onReset={reset}>
          <SearchBox label={t('list.search')} value={filters.search} onChange={(search) => set({ search })} />
          <FilterSelect
            label={t('list.type')}
            all={t('list.allTypes')}
            value={filters.type}
            options={CLIENT_TYPES.map((value) => ({ value, label: t(`type.${value}`) }))}
            onChange={(type) => set({ type })}
          />
          <FilterSelect
            label={t('list.status')}
            all={t('list.allStatuses')}
            value={filters.status}
            options={CLIENT_STATUSES.map((value) => ({ value, label: t(`status.${value}`) }))}
            onChange={(status) => set({ status })}
          />
          <FilterSelect
            label={t('list.risk')}
            all={t('list.allRisks')}
            value={filters.risk}
            options={RISK_LEVELS.map((value) => ({ value, label: t(`riskFull.${value}`) }))}
            onChange={(risk) => set({ risk })}
          />
          <FilterSelect
            label={t('list.consultant')}
            all={t('list.allConsultants')}
            value={filters.consultant}
            options={(consultants.data ?? []).map(({ id, name }) => ({ value: id, label: format.text(name) }))}
            onChange={(consultant) => set({ consultant })}
          />
          <MobileSort
            value={sort}
            options={columns.filter((c) => c.enableSorting).map((c) => ({ value: c.id, label: c.meta.label }))}
            onChange={(next) => set({ sort: next })}
          />
          <div className="ms-auto max-md:hidden">
            <ColumnMenu columns={columns} visibility={visibility} onChange={setVisibility} />
          </div>
        </FilterBar>
        <QueryView
          query={query}
          skeleton={<div className="pt-4"><RowsSkeleton /></div>}
          isEmpty={(result) => result.data.length === 0}
          empty={<EmptyState title={filtered ? t('common:table.noMatches') : t('list.empty')} className="py-16" />}
        >
          {(result) => (
            <>
              <DataTable
                label={t('title')}
                columns={columns}
                rows={result.data}
                sort={sort}
                onSortChange={(next) => set({ sort: next })}
                visibility={visibility}
                busy={query.isPlaceholderData}
              />
              <Pagination meta={result.meta} onPageChange={(next) => set({ page: String(next) })} />
            </>
          )}
        </QueryView>
      </section>
    </div>
  )
}
