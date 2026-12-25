import { PlusIcon, TableIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { DataTable, Pagination } from '@/components/common/data-table'
import { DateText } from '@/components/common/date-text'
import { FilterBar, FilterSelect, MobileSort, SearchBox } from '@/components/common/filter-bar'
import { MatterName } from '@/components/common/matter-link'
import { PageHeader } from '@/components/common/page-header'
import { EmptyState, QueryView } from '@/components/common/states'
import type { DataColumn } from '@/components/common/table-columns'
import { RowsSkeleton } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { useCan } from '@/features/auth/hooks'
import { CaseLink } from '@/features/cases/components/badges'
import { useConsultants } from '@/features/clients/hooks'
import { useFormat } from '@/lib/use-format'
import { useListParams } from '@/lib/use-list-params'
import { DaysText, UrgencyBadge, VerificationBadge } from '../components/badges'
import { useDeadlineList } from '../hooks'
import { DEADLINE_STATUSES, URGENCIES, VERIFICATIONS, type DeadlineListItem } from '../types'

function useDeadlineColumns(): DataColumn<DeadlineListItem>[] {
  const { t } = useTranslation('deadlines')
  const format = useFormat()
  return [
    {
      id: 'title',
      enableSorting: true,
      meta: { label: t('list.deadline') },
      cell: ({ row: { original: deadline } }) => (
        <div className="min-w-52 whitespace-normal">
          <Link to={`/deadlines/${deadline.id}`} className="font-medium underline-offset-4 hover:underline">
            {format.text(deadline.title)}
          </Link>
          <p className="text-muted-foreground"><MatterName matter={deadline.matter} /></p>
        </div>
      ),
    },
    { id: 'case', meta: { label: t('list.case') }, cell: ({ row }) => <CaseLink row={row.original.case} /> },
    {
      id: 'trigger',
      meta: { label: t('list.trigger') },
      cell: ({ row: { original: { trigger, start_on } } }) => (
        <div className="whitespace-normal">
          {format.text(trigger.name)}
          <p className="text-muted-foreground">{t('list.start')}: <DateText value={start_on} /></p>
        </div>
      ),
    },
    {
      id: 'due_on',
      enableSorting: true,
      meta: { label: t('list.due') },
      cell: ({ row: { original: deadline } }) => (
        <div>
          <DateText value={deadline.due_on} className="font-medium" />
          <p className="text-muted-foreground"><DaysText days={deadline.days_remaining} /></p>
        </div>
      ),
    },
    { id: 'urgency', enableSorting: true, meta: { label: t('list.urgency') }, cell: ({ row }) => <UrgencyBadge deadline={row.original} /> },
    {
      id: 'verification',
      enableSorting: true,
      meta: { label: t('list.verification') },
      cell: ({ row }) => <VerificationBadge verification={row.original.verification} />,
    },
    { id: 'responsible', meta: { label: t('list.responsible') }, cell: ({ row }) => format.text(row.original.responsible.name) },
  ]
}

export function DeadlinesPage() {
  const { t } = useTranslation('deadlines')
  const format = useFormat()
  const can = useCan()
  const { filters, sort = 'due_on', page, filtered, set, reset } =
    useListParams(['search', 'status', 'urgency', 'verification', 'responsible'] as const)
  const query = useDeadlineList({ ...filters, sort, page })
  const people = useConsultants().data ?? []
  const columns = useDeadlineColumns()
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <PageHeader
        title={t('title')}
        description={t('description')}
        actions={
          <div className="flex flex-wrap gap-2">
            {can('deadline_rules.manage') && (
              <Button asChild variant="outline">
                <Link to="/deadlines/rules">
                  <TableIcon />
                  {t('rulesLink')}
                </Link>
              </Button>
            )}
            {can('deadlines.manage') && (
              <Button asChild>
                <Link to="/deadlines/new">
                  <PlusIcon />
                  {t('new')}
                </Link>
              </Button>
            )}
          </div>
        }
      />
      <section aria-label={t('title')} className="min-w-0 rounded-lg border bg-card">
        <FilterBar filtered={filtered} onReset={reset}>
          <SearchBox label={t('list.search')} value={filters.search} onChange={(search) => set({ search })} />
          <FilterSelect
            label={t('list.urgency')}
            all={t('list.allUrgencies')}
            value={filters.urgency}
            options={URGENCIES.map((value) => ({ value, label: t(`urgency.${value}`) }))}
            onChange={(urgency) => set({ urgency })}
          />
          <FilterSelect
            label={t('list.verification')}
            all={t('list.allVerifications')}
            value={filters.verification}
            options={VERIFICATIONS.map((value) => ({ value, label: t(`verification.${value}`) }))}
            onChange={(verification) => set({ verification })}
          />
          <FilterSelect
            label={t('list.status')}
            all={t('list.allStatuses')}
            value={filters.status}
            options={DEADLINE_STATUSES.map((value) => ({ value, label: t(`status.${value}`) }))}
            onChange={(status) => set({ status })}
          />
          <FilterSelect
            label={t('list.responsible')}
            all={t('list.allResponsible')}
            value={filters.responsible}
            options={people.map(({ id, name }) => ({ value: id, label: format.text(name) }))}
            onChange={(responsible) => set({ responsible })}
          />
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
