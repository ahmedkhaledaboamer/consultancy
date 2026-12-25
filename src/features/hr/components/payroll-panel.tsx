import { zodResolver } from '@hookform/resolvers/zod'
import { PlusIcon } from 'lucide-react'
import { useState } from 'react'
import { FormProvider, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'
import { SelectField } from '@/components/common/fields'
import { FilterBar, FilterSelect, MobileSort } from '@/components/common/filter-bar'
import { FormDialog } from '@/components/common/form-dialog'
import { Money } from '@/components/common/money'
import { Note } from '@/components/common/note'
import { ServerTable } from '@/components/common/server-table'
import type { DataColumn } from '@/components/common/table-columns'
import { Button } from '@/components/ui/button'
import { useCan } from '@/features/auth/hooks'
import { dubaiToday } from '@/lib/today'
import { useFormSubmit } from '@/lib/use-form-submit'
import { useFormat } from '@/lib/use-format'
import { useList } from '@/lib/use-list-state'
import { requiredText } from '@/lib/validation'
import { useCreatePayroll, usePayrolls } from '../hooks'
import { PAYROLL_STATUSES, type PayrollItem } from '../types'
import { PayrollStatusBadge } from './hr-badges'

export function PayrollPanel() {
  const { t } = useTranslation('hr')
  const format = useFormat()
  const can = useCan()
  const { filters, sort = '-month', page, filtered, set, reset } = useList(['status'] as const)
  const [adding, setAdding] = useState(false)
  const query = usePayrolls({ ...filters, sort, page })
  const columns: DataColumn<PayrollItem>[] = [
    { id: 'month', meta: { label: t('fields.month') }, enableSorting: true, cell: ({ row: { original } }) => <Link to={`/hr/payroll/${original.id}`} className="font-medium text-primary underline-offset-4 hover:underline">{format.month(original.month, 'long')}</Link> },
    { id: 'status', meta: { label: t('fields.status') }, enableSorting: true, cell: ({ row }) => <PayrollStatusBadge status={row.original.status} /> },
    { id: 'employees', meta: { label: t('payroll.employees'), align: 'end' }, enableSorting: false, cell: ({ row }) => format.number(row.original.employees) },
    { id: 'gross', meta: { label: t('payroll.gross'), align: 'end' }, enableSorting: false, cell: ({ row }) => <Money value={row.original.gross} /> },
    { id: 'deductions', meta: { label: t('payroll.deductions'), align: 'end' }, enableSorting: false, cell: ({ row }) => <Money value={row.original.deductions} /> },
    { id: 'net', meta: { label: t('payroll.net'), align: 'end' }, enableSorting: true, cell: ({ row }) => <Money value={row.original.net} /> },
  ]
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <Note tone="locked">{t('payroll.note')}</Note>
      <section aria-label={t('tabs.payroll')} className="min-w-0 rounded-lg border bg-card">
        <FilterBar filtered={filtered} onReset={reset}>
          <FilterSelect label={t('fields.status')} all={t('payroll.allStatuses')} value={filters.status} options={PAYROLL_STATUSES.map((value) => ({ value, label: t(`payroll.status.${value}`) }))} onChange={(status) => set({ status })} />
          <MobileSort value={sort} options={columns.filter((column) => column.enableSorting).map((column) => ({ value: column.id, label: column.meta.label }))} onChange={(next) => set({ sort: next })} />
          {can('payroll.manage') && <Button className="ms-auto" onClick={() => setAdding(true)}><PlusIcon />{t('payroll.new')}</Button>}
        </FilterBar>
        <ServerTable label={t('tabs.payroll')} query={query} columns={columns} sort={sort} empty={t('payroll.empty')} onChange={set} />
      </section>
      {adding && <NewPayrollDialog onClose={() => setAdding(false)} />}
    </div>
  )
}

/** This month and the five before it. Which of them is possible is for the API to say. */
function recentMonths(): string[] {
  const [year, month] = dubaiToday().split('-').map(Number) as [number, number]
  return Array.from({ length: 6 }, (_, back) => new Date(Date.UTC(year, month - 1 - back, 1)).toISOString().slice(0, 7))
}

const schema = z.object({ month: requiredText })

function NewPayrollDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('hr')
  const format = useFormat()
  const navigate = useNavigate()
  const create = useCreatePayroll()
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { month: '' } })
  const dialog = useFormSubmit(form, async ({ month }) => {
    const payroll = await create.mutateAsync(month)
    toast.success(t('payroll.created'))
    void navigate(`/hr/payroll/${payroll.id}`)
  }, onClose)
  return (
    <FormProvider {...form}>
      <FormDialog title={t('payroll.new')} description={t('payroll.newText')} submit={t('payroll.create')} {...dialog} onClose={onClose}>
        <SelectField name="month" label={t('fields.month')} options={recentMonths().map((value) => ({ value, label: format.month(value, 'long') }))} />
      </FormDialog>
    </FormProvider>
  )
}
