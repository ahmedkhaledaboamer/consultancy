import { PlusIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { DataTable, Pagination } from '@/components/common/data-table'
import { DateText } from '@/components/common/date-text'
import { FilterBar, FilterSelect, MobileSort, SearchBox } from '@/components/common/filter-bar'
import { PageHeader } from '@/components/common/page-header'
import { EmptyState, QueryView } from '@/components/common/states'
import type { DataColumn } from '@/components/common/table-columns'
import { RowsSkeleton } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { useCan } from '@/features/auth/hooks'
import { useCourtOptions } from '@/features/cases/hooks'
import { useFormat } from '@/lib/use-format'
import { useListParams } from '@/lib/use-list-params'
import { LicenceBadge } from '../components/badges'
import { useAdvocates } from '../hooks'
import { LICENCE_STATES, type AdvocateListItem } from '../types'

function useAdvocateColumns(): DataColumn<AdvocateListItem>[] {
  const { t } = useTranslation('advocates')
  const format = useFormat()
  const can = useCan()
  const columns: DataColumn<AdvocateListItem>[] = [
    {
      id: 'name',
      enableSorting: true,
      meta: { label: t('list.advocate') },
      cell: ({ row: { original: advocate } }) => (
        <div>
          <Link to={`/advocates/${advocate.id}`} className="font-medium underline-offset-4 hover:underline">
            {format.text(advocate.name)}
          </Link>
          <p className="text-muted-foreground"><bdi dir="ltr">{advocate.id}</bdi></p>
        </div>
      ),
    },
    { id: 'firm', enableSorting: true, meta: { label: t('list.firm') }, cell: ({ row }) => format.text(row.original.firm) },
  ]
  if (can('cases.view')) {
    columns.push(
      {
        id: 'licence',
        enableSorting: true,
        meta: { label: t('list.licence') },
        cell: ({ row: { original: { licence } } }) => licence && (
          <span className="inline-flex flex-wrap items-center gap-1.5">
            <LicenceBadge licence={licence} />
            <DateText value={licence.expires_on} className="text-muted-foreground" />
          </span>
        ),
      },
      {
        id: 'courts',
        meta: { label: t('list.courts') },
        cell: ({ row }) => (
          <div className="min-w-48 whitespace-normal">
            {row.original.courts?.map((court) => format.text(court)).join(format.isRtl ? '، ' : ', ')}
          </div>
        ),
      },
      { id: 'cases', meta: { label: t('list.cases'), align: 'end' }, cell: ({ row }) => format.number(row.original.case_count ?? 0) },
    )
  }
  if (can('advocates.pay')) {
    if (!can('cases.view')) {
      columns.push(
        { id: 'agreed', meta: { label: t('list.agreed'), align: 'end' }, cell: ({ row }) => format.money(row.original.fees!.agreed) },
        { id: 'paid', meta: { label: t('list.paid'), align: 'end' }, cell: ({ row }) => format.money(row.original.fees!.paid) },
      )
    }
    columns.push({
      id: 'outstanding',
      enableSorting: true,
      meta: { label: t('list.outstanding'), align: 'end' },
      cell: ({ row }) => format.money(row.original.fees!.outstanding),
    })
  }
  return columns
}

export function AdvocatesPage() {
  const { t } = useTranslation('advocates')
  const format = useFormat()
  const can = useCan()
  const seesProfile = can('cases.view')
  const { filters, sort = 'name', page, filtered, set, reset } = useListParams(['search', 'licence', 'court'] as const)
  const query = useAdvocates({ ...filters, sort, page })
  const courts = useCourtOptions().data?.courts ?? []
  const columns = useAdvocateColumns()
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <PageHeader
        title={t('title')}
        description={t(seesProfile ? 'description' : 'feesDescription')}
        actions={can('advocates.manage') && (
          <Button asChild>
            <Link to="/advocates/new">
              <PlusIcon />
              {t('new')}
            </Link>
          </Button>
        )}
      />
      <section aria-label={t('title')} className="min-w-0 rounded-lg border bg-card">
        <FilterBar filtered={filtered} onReset={reset}>
          <SearchBox label={t(seesProfile ? 'list.search' : 'list.searchFees')} value={filters.search} onChange={(search) => set({ search })} />
          {seesProfile && (
            <>
              <FilterSelect
                label={t('list.licence')}
                all={t('list.allLicences')}
                value={filters.licence}
                options={LICENCE_STATES.map((value) => ({ value, label: t(`licence.${value}`) }))}
                onChange={(licence) => set({ licence })}
              />
              <FilterSelect
                label={t('list.courts')}
                all={t('list.allCourts')}
                value={filters.court}
                options={courts.map(({ id, name }) => ({ value: id, label: format.text(name) }))}
                onChange={(court) => set({ court })}
              />
            </>
          )}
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
