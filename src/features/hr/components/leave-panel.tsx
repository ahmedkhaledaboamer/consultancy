import { PlusIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { FilterBar, FilterSelect, MobileSort, SearchBox } from '@/components/common/filter-bar'
import { ServerTable } from '@/components/common/server-table'
import type { DataColumn } from '@/components/common/table-columns'
import { Button } from '@/components/ui/button'
import { useCan } from '@/features/auth/hooks'
import { useFormat } from '@/lib/use-format'
import { useList } from '@/lib/use-list-state'
import { useLeaveRequests } from '../hooks'
import { LEAVE_STATUSES, LEAVE_TYPES, type LeaveRequest } from '../types'
import { LeaveStatusBadge } from './hr-badges'
import { LeaveActions, LeaveDialog } from './leave-parts'

const FILTERS = ['search', 'type', 'status'] as const

export function LeavePanel() {
  const { t } = useTranslation('hr')
  const format = useFormat()
  const can = useCan()
  const { filters, sort = 'status', page, filtered, set, reset } = useList(FILTERS)
  const [adding, setAdding] = useState(false)
  const query = useLeaveRequests({ ...filters, sort, page })
  const seesType = can('hr.manage') || can('leave.approve')
  const columns: DataColumn<LeaveRequest>[] = [
    {
      id: 'employee', meta: { label: t('fields.employee') }, enableSorting: true,
      cell: ({ row: { original } }) => <Link to={`/hr/employees/${original.employee.id}${seesType ? '?tab=leave' : ''}`} className="font-medium text-primary underline-offset-4 hover:underline">{format.text(original.employee.name)}</Link>,
    },
    { id: 'from', meta: { label: t('fields.from') }, enableSorting: true, cell: ({ row: { original } }) => <span className="whitespace-normal">{format.date(original.from)} – {format.date(original.to)}</span> },
    { id: 'days', meta: { label: t('fields.days'), align: 'end' }, enableSorting: true, cell: ({ row }) => format.number(row.original.days) },
    { id: 'type', meta: { label: t('fields.type') }, enableSorting: false, cell: ({ row: { original } }) => (original.type ? t(`leave.type.${original.type}`) : <span className="text-muted-foreground">{t('leave.hiddenType')}</span>) },
    {
      id: 'status', meta: { label: t('fields.status') }, enableSorting: true,
      cell: ({ row: { original } }) => (
        <span className="grid justify-items-start gap-1 whitespace-normal">
          <LeaveStatusBadge status={original.status} />
          {original.rejection && <span className="text-xs text-muted-foreground">{t('leave.reason', { reason: format.text(original.rejection) })}</span>}
        </span>
      ),
    },
    { id: 'actions', meta: { label: '' }, enableSorting: false, cell: ({ row }) => <LeaveActions request={row.original} /> },
  ]
  return (
    <section aria-label={t('tabs.leave')} className="min-w-0 rounded-lg border bg-card">
      <FilterBar filtered={filtered} onReset={reset}>
        <SearchBox label={t('leave.search')} value={filters.search} onChange={(search) => set({ search })} />
        <FilterSelect label={t('fields.status')} all={t('leave.allStatuses')} value={filters.status} options={LEAVE_STATUSES.map((value) => ({ value, label: t(`leave.status.${value}`) }))} onChange={(status) => set({ status })} />
        {seesType && <FilterSelect label={t('fields.type')} all={t('leave.allTypes')} value={filters.type} options={LEAVE_TYPES.map((value) => ({ value, label: t(`leave.type.${value}`) }))} onChange={(type) => set({ type })} />}
        <MobileSort value={sort} options={columns.filter((column) => column.enableSorting).map((column) => ({ value: column.id, label: column.meta.label }))} onChange={(next) => set({ sort: next })} />
        {can('hr.manage') && <Button className="ms-auto" onClick={() => setAdding(true)}><PlusIcon />{t('leave.new')}</Button>}
      </FilterBar>
      <ServerTable label={t('tabs.leave')} query={query} columns={columns} sort={sort} empty={t('leave.empty')} onChange={set} />
      {adding && <LeaveDialog mode="hr" onClose={() => setAdding(false)} />}
    </section>
  )
}
