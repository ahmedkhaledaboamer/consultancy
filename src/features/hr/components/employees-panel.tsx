import { PlusIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { FilterBar, FilterSelect, MobileSort, SearchBox } from '@/components/common/filter-bar'
import { Ref } from '@/components/common/money'
import { ServerTable } from '@/components/common/server-table'
import { StatusBadge } from '@/components/common/status-badge'
import type { DataColumn } from '@/components/common/table-columns'
import { Button } from '@/components/ui/button'
import { useCan } from '@/features/auth/hooks'
import { useFormat } from '@/lib/use-format'
import { useList } from '@/lib/use-list-state'
import { useEmployees } from '../hooks'
import { DEPARTMENTS, type EmployeeItem } from '../types'
import { ExpiryBadge } from './hr-badges'

const FILTERS = ['search', 'department', 'status'] as const

export function EmployeesPanel() {
  const { t } = useTranslation('hr')
  const format = useFormat()
  const can = useCan()
  const { filters, sort = 'name', page, filtered, set, reset } = useList(FILTERS)
  const query = useEmployees({ ...filters, sort, page })
  const columns: DataColumn<EmployeeItem>[] = [
    {
      id: 'name', meta: { label: t('fields.name') }, enableSorting: true,
      cell: ({ row: { original } }) => (
        <span className="grid whitespace-normal">
          <Link to={`/hr/employees/${original.id}`} className="font-medium text-primary underline-offset-4 hover:underline">{format.text(original.name)}</Link>
          <span className="text-muted-foreground">{format.text(original.title)} · <Ref>{original.id}</Ref></span>
        </span>
      ),
    },
    { id: 'department', meta: { label: t('fields.department') }, enableSorting: true, cell: ({ row }) => t(`department.${row.original.department}`) },
    { id: 'joined_on', meta: { label: t('fields.joined') }, enableSorting: true, cell: ({ row }) => format.date(row.original.joined_on) },
    {
      id: 'status', meta: { label: t('fields.status') }, enableSorting: false,
      cell: ({ row: { original } }) => (original.on_leave
        ? <StatusBadge tone="warning">{t('employees.onLeave')}</StatusBadge>
        : <StatusBadge tone={original.status === 'active' ? 'success' : 'neutral'}>{t(`employees.${original.status}`)}</StatusBadge>),
    },
    {
      id: 'documents', meta: { label: t('fields.documents') }, enableSorting: true,
      cell: ({ row: { original } }) => (original.documents
        ? <span className="inline-flex items-center gap-1.5"><ExpiryBadge state={original.documents.state} />{original.documents.state !== 'valid' && original.documents.count > 1 && format.number(original.documents.count)}</span>
        : <span className="text-muted-foreground">{t('employees.noDocuments')}</span>),
    },
  ]
  return (
    <section aria-label={t('tabs.employees')} className="min-w-0 rounded-lg border bg-card">
      <FilterBar filtered={filtered} onReset={reset}>
        <SearchBox label={t('employees.search')} value={filters.search} onChange={(search) => set({ search })} />
        <FilterSelect label={t('fields.department')} all={t('employees.allDepartments')} value={filters.department} options={DEPARTMENTS.map((value) => ({ value, label: t(`department.${value}`) }))} onChange={(department) => set({ department })} />
        <FilterSelect label={t('fields.status')} all={t('employees.allStatuses')} value={filters.status} options={(['active', 'left'] as const).map((value) => ({ value, label: t(`employees.${value}`) }))} onChange={(status) => set({ status })} />
        <MobileSort value={sort} options={columns.filter((column) => column.enableSorting).map((column) => ({ value: column.id, label: column.meta.label }))} onChange={(next) => set({ sort: next })} />
        {can('hr.manage') && <Button asChild className="ms-auto"><Link to="/hr/employees/new"><PlusIcon />{t('employees.new')}</Link></Button>}
      </FilterBar>
      <ServerTable label={t('tabs.employees')} query={query} columns={columns} sort={sort} empty={t('employees.empty')} onChange={set} />
    </section>
  )
}
