import { PlusIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { DataTable, Pagination } from '@/components/common/data-table'
import { DateTimeText } from '@/components/common/date-text'
import { FilterBar, FilterSelect, MobileSort, SearchBox } from '@/components/common/filter-bar'
import { MatterName } from '@/components/common/matter-link'
import { PageHeader } from '@/components/common/page-header'
import { EmptyState, QueryView } from '@/components/common/states'
import type { DataColumn } from '@/components/common/table-columns'
import { RowsSkeleton } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { AdvocateName } from '@/features/advocates/components/badges'
import { useAdvocateOptions } from '@/features/advocates/hooks'
import { useCan } from '@/features/auth/hooks'
import { useConsultants } from '@/features/clients/hooks'
import { ConfidentialBadge } from '@/features/matters/components/badges'
import type { LocalizedText } from '@/lib/types'
import { useFormat } from '@/lib/use-format'
import { useListParams } from '@/lib/use-list-params'
import { CaseNumber, CaseStatusBadge } from '../components/badges'
import { useCases, useCourtOptions } from '../hooks'
import { CASE_LEVELS, CASE_STATUSES, type CaseListItem } from '../types'

function useCaseColumns(): DataColumn<CaseListItem>[] {
  const { t } = useTranslation('cases')
  const format = useFormat()
  return [
    {
      id: 'case_number',
      enableSorting: true,
      meta: { label: t('list.case') },
      cell: ({ row: { original: row } }) => (
        <div className="min-w-44 whitespace-normal">
          <Link to={`/cases/${row.id}`} className="font-medium underline-offset-4 hover:underline">
            <CaseNumber value={row.case_number} />
          </Link>
          <p className="text-muted-foreground"><MatterName matter={row.matter} /></p>
          {row.confidential && <ConfidentialBadge />}
        </div>
      ),
    },
    {
      id: 'client',
      enableSorting: true,
      meta: { label: t('list.client') },
      cell: ({ row }) => (
        <Link to={`/clients/${row.original.client.id}`} className="whitespace-normal underline-offset-4 hover:underline">
          {format.text(row.original.client.name)}
        </Link>
      ),
    },
    {
      id: 'court',
      meta: { label: t('list.court') },
      cell: ({ row }) => (
        <div className="whitespace-normal">
          {format.text(row.original.court.name)}
          <p className="text-muted-foreground">{t(`level.${row.original.level}`)}</p>
        </div>
      ),
    },
    { id: 'status', enableSorting: true, meta: { label: t('list.status') }, cell: ({ row }) => <CaseStatusBadge status={row.original.status} /> },
    {
      id: 'advocate',
      meta: { label: t('list.advocate') },
      cell: ({ row: { original: { advocate } } }) => advocate
        ? <div className="whitespace-normal"><AdvocateName advocate={advocate} /></div>
        : <span className="text-muted-foreground">{t('list.noAdvocate')}</span>,
    },
    { id: 'consultant', meta: { label: t('list.consultant') }, cell: ({ row }) => <span className="whitespace-normal">{format.text(row.original.consultant.name)}</span> },
    {
      id: 'next_hearing_at',
      enableSorting: true,
      meta: { label: t('list.nextHearing') },
      cell: ({ row: { original: { next_hearing_at: at } } }) => at
        ? <DateTimeText value={at} className="whitespace-normal" />
        : <span className="text-muted-foreground">{t('list.noHearing')}</span>,
    },
  ]
}

export function CasesPage() {
  const { t } = useTranslation('cases')
  const format = useFormat()
  const can = useCan()
  const { filters, sort = 'next_hearing_at', page, filtered, set, reset } =
    useListParams(['search', 'court', 'level', 'status', 'advocate', 'consultant'] as const)
  const query = useCases({ ...filters, sort, page })
  const courts = useCourtOptions().data?.courts ?? []
  const advocates = useAdvocateOptions().data ?? []
  const people = useConsultants().data ?? []
  const columns = useCaseColumns()
  const named = (rows: { id: string; name: LocalizedText }[]) => rows.map(({ id, name }) => ({ value: id, label: format.text(name) }))
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <PageHeader
        title={t('title')}
        description={t('description')}
        actions={can('cases.manage') && (
          <Button asChild>
            <Link to="/cases/new">
              <PlusIcon />
              {t('new')}
            </Link>
          </Button>
        )}
      />
      <section aria-label={t('title')} className="min-w-0 rounded-lg border bg-card">
        <FilterBar filtered={filtered} onReset={reset}>
          <SearchBox label={t('list.search')} value={filters.search} onChange={(search) => set({ search })} />
          <FilterSelect label={t('list.court')} all={t('list.allCourts')} value={filters.court} options={named(courts)} onChange={(court) => set({ court })} />
          <FilterSelect
            label={t('list.level')}
            all={t('list.allLevels')}
            value={filters.level}
            options={CASE_LEVELS.map((value) => ({ value, label: t(`level.${value}`) }))}
            onChange={(level) => set({ level })}
          />
          <FilterSelect
            label={t('list.status')}
            all={t('list.allStatuses')}
            value={filters.status}
            options={CASE_STATUSES.map((value) => ({ value, label: t(`status.${value}`) }))}
            onChange={(status) => set({ status })}
          />
          <FilterSelect label={t('list.advocate')} all={t('list.allAdvocates')} value={filters.advocate} options={named(advocates)} onChange={(advocate) => set({ advocate })} />
          <FilterSelect label={t('list.consultant')} all={t('list.allConsultants')} value={filters.consultant} options={named(people)} onChange={(consultant) => set({ consultant })} />
          <MobileSort
            value={sort}
            options={columns.filter((c) => c.enableSorting).map((c) => ({ value: c.id, label: c.meta.label }))}
            onChange={(next) => set({ sort: next })}
          />
        </FilterBar>
        <QueryView
          query={query}
          skeleton={<div className="pt-4"><RowsSkeleton /></div>}
          isEmpty={(result) => result.data.length === 0}
          empty={<EmptyState title={t('list.empty')} className="py-16" />}
        >
          {(result) => (
            <>
              <DataTable
                label={t('title')}
                columns={columns}
                rows={result.data}
                sort={sort}
                busy={query.isPlaceholderData}
                onSortChange={(next) => set({ sort: next })}
              />
              <Pagination meta={result.meta} onPageChange={(next) => set({ page: String(next) })} />
            </>
          )}
        </QueryView>
      </section>
    </div>
  )
}
