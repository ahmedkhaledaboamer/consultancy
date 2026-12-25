import { KanbanIcon, PlusIcon, TableIcon, UserCheckIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { FilterBar, FilterSelect, MobileSort, SearchBox } from '@/components/common/filter-bar'
import { MatterLink } from '@/components/common/matter-link'
import { Ref } from '@/components/common/money'
import { ServerTable } from '@/components/common/server-table'
import { EmptyState, QueryView } from '@/components/common/states'
import type { DataColumn } from '@/components/common/table-columns'
import { ViewSwitch } from '@/components/common/view-switch'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useCan } from '@/features/auth/hooks'
import { useApiErrorMessage } from '@/lib/use-form-errors'
import { useFormat } from '@/lib/use-format'
import { useList } from '@/lib/use-list-state'
import { useSavedView } from '@/lib/use-saved-view'
import { useAssignees, useChangeTaskStatus, useTaskBoard, useTasks } from '../hooks'
import { TASK_PRIORITIES, TASK_STATUSES, type TaskFilters, type TaskItem, type TaskStatus } from '../types'
import { DueLabel, PriorityLabel, TaskStatusBadge } from './badges'
import { TaskBoard, TaskCounts } from './task-board'
import { TaskForm } from './task-form'
import { TaskStatusMenu } from './task-status-menu'

const VIEW_KEY = 'erp.tasks.view'
const FILTERS = ['search', 'assignee', 'priority', 'status', 'due', 'mine'] as const

/** All tasks the user may see, or those of one matter. */
export function TasksPanel({ matterId }: { matterId?: string }) {
  const { t } = useTranslation('tasks')
  const format = useFormat()
  const can = useCan()
  const { filters, sort = 'due_on', page, filtered, set, reset } = useList(FILTERS, matterId !== undefined)
  const [view, setView] = useSavedView(VIEW_KEY, ['board', 'table'])
  const [creating, setCreating] = useState(false)
  const assignees = useAssignees(matterId)
  const errorMessage = useApiErrorMessage()
  const change = useChangeTaskStatus()
  const move = ({ id }: TaskItem, status: TaskStatus) => change.mutate({ id, status }, { onError: (error) => toast.error(errorMessage(error)) })
  const columns = useTaskColumns(matterId === undefined, move)
  const { status, ...shared } = { ...filters, matter: matterId }

  return (
    <section aria-label={t('title')} className="min-w-0 rounded-lg border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b p-3">
        <ViewSwitch
          label={t('view.label')}
          view={view}
          onChange={setView}
          views={[
            { key: 'board', label: t('view.board'), icon: KanbanIcon },
            { key: 'table', label: t('view.table'), icon: TableIcon },
          ]}
        />
        <div className="flex gap-2">
          <Button variant={filters.mine ? 'secondary' : 'outline'} aria-pressed={filters.mine === '1'} onClick={() => set({ mine: filters.mine ? '' : '1' })}>
            <UserCheckIcon />{t('mine')}
          </Button>
          {can('tasks.manage') && <Button onClick={() => setCreating(true)}><PlusIcon />{t('new')}</Button>}
        </div>
      </div>
      <FilterBar filtered={filtered} onReset={reset}>
        <SearchBox label={t('search')} value={filters.search} onChange={(search) => set({ search })} />
        {!filters.mine && (
          <FilterSelect
            label={t('fields.assignee')}
            all={t('allAssignees')}
            value={filters.assignee}
            options={(assignees.data ?? []).map(({ id, name }) => ({ value: id, label: format.text(name) }))}
            onChange={(assignee) => set({ assignee })}
          />
        )}
        <FilterSelect
          label={t('fields.priority')}
          all={t('allPriorities')}
          value={filters.priority}
          options={TASK_PRIORITIES.map((value) => ({ value, label: t(`priority.${value}`) }))}
          onChange={(priority) => set({ priority })}
        />
        <FilterSelect
          label={t('fields.due')}
          all={t('allDue')}
          value={filters.due}
          options={(['overdue', 'today'] as const).map((value) => ({ value, label: t(`dueFilter.${value}`) }))}
          onChange={(due) => set({ due })}
        />
        {/* The board already shows every status in its own column. */}
        {view === 'table' && (
          <>
            <FilterSelect
              label={t('fields.status')}
              all={t('allStatuses')}
              value={status}
              options={TASK_STATUSES.map((value) => ({ value, label: t(`status.${value}`) }))}
              onChange={(next) => set({ status: next })}
            />
            <MobileSort
              value={sort}
              options={columns.filter((column) => column.enableSorting).map((column) => ({ value: column.id, label: column.meta.label }))}
              onChange={(next) => set({ sort: next })}
            />
          </>
        )}
      </FilterBar>
      {view === 'table' ? (
        <TaskTable filters={{ ...shared, status, sort, page }} columns={columns} onChange={set} />
      ) : (
        <BoardView filters={shared} withMatter={matterId === undefined} onMove={move} />
      )}
      {creating && <TaskForm matterId={matterId} onClose={() => setCreating(false)} />}
    </section>
  )
}

function TaskTable({
  filters, columns, onChange,
}: {
  filters: TaskFilters & { sort: string }
  columns: DataColumn<TaskItem>[]
  onChange: (change: { sort?: string; page?: string }) => void
}) {
  const { t } = useTranslation('tasks')
  return <ServerTable label={t('title')} query={useTasks(filters)} columns={columns} sort={filters.sort} empty={t('empty')} onChange={onChange} />
}

function BoardView({ filters, withMatter, onMove }: { filters: TaskFilters; withMatter: boolean; onMove: (task: TaskItem, status: TaskStatus) => void }) {
  const { t } = useTranslation('tasks')
  const query = useTaskBoard(filters)
  return (
    <QueryView
      query={query}
      skeleton={<div className="flex gap-3 overflow-hidden p-3">{TASK_STATUSES.map((status) => <Skeleton key={status} className="h-80 min-w-48 flex-1" />)}</div>}
      isEmpty={(columns) => columns.every((column) => column.total === 0)}
      empty={<EmptyState title={t('empty')} className="py-12" />}
    >
      {(columns) => <TaskBoard columns={columns} busy={query.isPlaceholderData} withMatter={withMatter} onMove={onMove} />}
    </QueryView>
  )
}

function useTaskColumns(withMatter: boolean, onMove: (task: TaskItem, status: TaskStatus) => void): DataColumn<TaskItem>[] {
  const { t } = useTranslation('tasks')
  const format = useFormat()
  return [
    {
      id: 'title', meta: { label: t('fields.title') }, enableSorting: true,
      cell: ({ row: { original: task } }) => (
        <span className="grid gap-0.5 whitespace-normal">
          <Link to={`/tasks/${task.id}`} className="font-medium underline-offset-4 hover:underline">{format.text(task.title)}</Link>
          <span className="flex flex-wrap items-center gap-x-3 text-muted-foreground"><Ref>{task.id}</Ref><TaskCounts task={task} /></span>
        </span>
      ),
    },
    ...(withMatter
      ? [{
          id: 'matter', meta: { label: t('fields.matter') }, enableSorting: false,
          cell: ({ row: { original: task } }) => (
            <span className="block whitespace-normal">
              <MatterLink matter={task.matter} />
              {task.client && <span className="block text-muted-foreground">{format.text(task.client)}</span>}
            </span>
          ),
        } satisfies DataColumn<TaskItem>]
      : []),
    { id: 'assignee', meta: { label: t('fields.assignee') }, enableSorting: true, cell: ({ row }) => format.text(row.original.assignee.name) },
    { id: 'priority', meta: { label: t('fields.priority') }, enableSorting: true, cell: ({ row }) => <PriorityLabel priority={row.original.priority} /> },
    { id: 'due_on', meta: { label: t('fields.due') }, enableSorting: true, cell: ({ row }) => <DueLabel task={row.original} /> },
    {
      id: 'status', meta: { label: t('fields.status') }, enableSorting: true,
      cell: ({ row: { original: task } }) => (
        <span className="inline-flex items-center gap-1">
          <TaskStatusBadge status={task.status} />
          <TaskStatusMenu task={task} compact onSelect={(status) => onMove(task, status)} />
        </span>
      ),
    },
  ]
}
