import { KanbanIcon, PlusIcon, TableIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { FilterBar, FilterSelect, MobileSort, SearchBox } from '@/components/common/filter-bar'
import { PageHeader } from '@/components/common/page-header'
import { EmptyState, QueryView } from '@/components/common/states'
import { RowsSkeleton } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useCan } from '@/features/auth/hooks'
import { useConsultants } from '@/features/clients/hooks'
import { storage } from '@/lib/storage'
import { useFormat } from '@/lib/use-format'
import { useListParams } from '@/lib/use-list-params'
import { Board } from '../components/board'
import { MattersTable } from '../components/matters-table'
import { useMatterColumns } from '../components/use-matter-columns'
import { useBoard, useMatters } from '../hooks'
import { MATTER_STATUSES, MATTER_TYPES, type MatterListFilters } from '../types'

const VIEW_KEY = 'erp.matters.view'
const VIEWS = [
  { key: 'table', icon: TableIcon },
  { key: 'board', icon: KanbanIcon },
] as const
type View = (typeof VIEWS)[number]['key']

const EMPTY = <EmptyMatters />

export function MattersPage() {
  const { t } = useTranslation('matters')
  const format = useFormat()
  const can = useCan()
  const [view, setView] = useState<View>(() => (storage.get(VIEW_KEY) === 'board' ? 'board' : 'table'))
  const { filters, sort = '-opened_on', page, filtered, set, reset } = useListParams(['search', 'type', 'lead', 'status'] as const)
  const consultants = useConsultants()
  const sortable = useMatterColumns().filter((column) => column.enableSorting)

  const choose = (next: View) => {
    storage.set(VIEW_KEY, next)
    setView(next)
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <PageHeader
        title={t('title')}
        description={t('description')}
        actions={
          <div className="flex flex-wrap gap-2">
            <div role="group" aria-label={t('view.label')} className="flex rounded-lg border bg-card p-0.5">
              {VIEWS.map(({ key, icon: Icon }) => (
                <Button
                  key={key}
                  variant={view === key ? 'secondary' : 'ghost'}
                  size="sm"
                  aria-pressed={view === key}
                  onClick={() => choose(key)}
                >
                  <Icon />
                  {t(`view.${key}`)}
                </Button>
              ))}
            </div>
            {can('matters.manage') && (
              <Button asChild>
                <Link to="/matters/new">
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
            label={t('list.type')}
            all={t('list.allTypes')}
            value={filters.type}
            options={MATTER_TYPES.map((value) => ({ value, label: t(`type.${value}`) }))}
            onChange={(type) => set({ type })}
          />
          {/* The board already shows every status in its own column. */}
          {view === 'table' && (
            <FilterSelect
              label={t('list.status')}
              all={t('list.allStatuses')}
              value={filters.status}
              options={MATTER_STATUSES.map((value) => ({ value, label: t(`status.${value}`) }))}
              onChange={(status) => set({ status })}
            />
          )}
          <FilterSelect
            label={t('list.lead')}
            all={t('list.allLeads')}
            value={filters.lead}
            options={(consultants.data ?? []).map(({ id, name }) => ({ value: id, label: format.text(name) }))}
            onChange={(lead) => set({ lead })}
          />
          {view === 'table' && (
            <MobileSort
              value={sort}
              options={sortable.map((c) => ({ value: c.id, label: c.meta.label }))}
              onChange={(next) => set({ sort: next })}
            />
          )}
        </FilterBar>
        {view === 'table' ? (
          <TableView
            filters={{ ...filters, sort, page }}
            onSortChange={(next) => set({ sort: next })}
            onPageChange={(next) => set({ page: String(next) })}
          />
        ) : (
          <BoardView filters={{ search: filters.search, type: filters.type, lead: filters.lead }} />
        )}
      </section>
    </div>
  )
}

function EmptyMatters() {
  const { t } = useTranslation('matters')
  return <EmptyState title={t('list.empty')} className="py-16" />
}

function TableView({
  filters,
  onSortChange,
  onPageChange,
}: {
  filters: MatterListFilters & { sort: string }
  onSortChange: (sort: string) => void
  onPageChange: (page: number) => void
}) {
  const query = useMatters(filters)
  const columns = useMatterColumns()
  return (
    <QueryView
      query={query}
      skeleton={<div className="pt-4"><RowsSkeleton /></div>}
      isEmpty={(result) => result.data.length === 0}
      empty={EMPTY}
    >
      {(result) => (
        <MattersTable
          result={result}
          columns={columns}
          sort={filters.sort}
          busy={query.isPlaceholderData}
          onSortChange={onSortChange}
          onPageChange={onPageChange}
        />
      )}
    </QueryView>
  )
}

function BoardView({ filters }: { filters: MatterListFilters }) {
  const query = useBoard(filters)
  return (
    <QueryView
      query={query}
      skeleton={
        <div className="flex gap-3 overflow-hidden p-3">
          {MATTER_STATUSES.map((status) => <Skeleton key={status} className="h-80 min-w-48 flex-1" />)}
        </div>
      }
      isEmpty={(columns) => columns.every((column) => column.total === 0)}
      empty={EMPTY}
    >
      {(columns) => <Board columns={columns} busy={query.isPlaceholderData} />}
    </QueryView>
  )
}
