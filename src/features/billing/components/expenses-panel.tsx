import { zodResolver } from '@hookform/resolvers/zod'
import { LockIcon, PencilIcon, PlusIcon } from 'lucide-react'
import { useState } from 'react'
import { FormProvider, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'
import { MoneyField, SelectField, TextField } from '@/components/common/fields'
import { FilterBar, FilterSelect, MobileSort, SearchBox } from '@/components/common/filter-bar'
import { FormDialog } from '@/components/common/form-dialog'
import { MatterLink } from '@/components/common/matter-link'
import { Money, Ref } from '@/components/common/money'
import { ServerTable } from '@/components/common/server-table'
import { StatusBadge } from '@/components/common/status-badge'
import type { DataColumn } from '@/components/common/table-columns'
import { Button } from '@/components/ui/button'
import { useCan } from '@/features/auth/hooks'
import { MatterField } from '@/features/matters/components/matter-fields'
import { dubaiToday } from '@/lib/today'
import { useFormSubmit } from '@/lib/use-form-submit'
import { useFormat } from '@/lib/use-format'
import { useList } from '@/lib/use-list-state'
import { money, requiredDate, requiredText } from '@/lib/validation'
import { useExpenses, useSaveExpense } from '../hooks'
import type { Expense } from '../types'
import { useTaxOptions } from '../use-tax-options'

const FILTERS = ['search', 'status'] as const
const STATUSES = ['unbilled', 'on_draft', 'billed'] as const
const TONES = { unbilled: 'warning', on_draft: 'neutral', billed: 'success' } as const

/** Costs paid for clients, until they are on an invoice. */
export function ExpensesPanel({ matterId }: { matterId?: string }) {
  const { t } = useTranslation('billing')
  const format = useFormat()
  const can = useCan()
  const { filters, sort = '-date', page, filtered, set, reset } = useList(FILTERS, matterId !== undefined)
  const [editing, setEditing] = useState<Expense | 'new'>()
  const query = useExpenses({ ...filters, matter: matterId, sort, page })
  const columns: DataColumn<Expense>[] = [
    {
      id: 'id', meta: { label: t('fields.description') }, enableSorting: true,
      cell: ({ row: { original } }) => (
        <span className="grid whitespace-normal">
          <span className="font-medium">
            {original.description
              ? <bdi>{format.text(original.description)}</bdi>
              : <span className="inline-flex items-center gap-1 font-normal text-muted-foreground"><LockIcon aria-hidden className="size-3.5" />{t('invoice.hidden')}</span>}
          </span>
          <span className="text-muted-foreground"><Ref>{original.id}</Ref></span>
        </span>
      ),
    },
    { id: 'date', meta: { label: t('fields.date') }, enableSorting: true, cell: ({ row }) => format.date(row.original.date) },
    ...(matterId ? [] : [
      { id: 'client', meta: { label: t('fields.client') }, enableSorting: true, cell: ({ row }) => <span className="whitespace-normal">{format.text(row.original.client.name)}</span> },
      { id: 'matter', meta: { label: t('fields.matter') }, enableSorting: false, cell: ({ row }) => <span className="whitespace-normal"><MatterLink matter={row.original.matter} /></span> },
    ] satisfies DataColumn<Expense>[]),
    {
      id: 'status', meta: { label: t('fields.status') }, enableSorting: false,
      cell: ({ row: { original } }) => (
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <StatusBadge tone={TONES[original.status]}>{t(`expense.status.${original.status}`)}</StatusBadge>
          {original.invoice_id && <Link to={`/billing/invoices/${original.invoice_id}`} className="text-primary underline-offset-4 hover:underline"><Ref>{original.invoice_id}</Ref></Link>}
        </span>
      ),
    },
    {
      id: 'amount', meta: { label: t('fields.amount'), align: 'end' }, enableSorting: true,
      cell: ({ row: { original } }) => (
        <span className="inline-flex items-center gap-1">
          <Money value={original.amount} />
          {original.can_edit && <Button variant="ghost" size="icon-sm" aria-label={t('expense.editOf', { id: original.id })} onClick={() => setEditing(original)}><PencilIcon /></Button>}
        </span>
      ),
    },
  ]
  return (
    <section aria-label={t('tabs.expenses')} className="min-w-0 rounded-lg border bg-card">
      <FilterBar filtered={filtered} onReset={reset}>
        <SearchBox label={t('expense.search')} value={filters.search} onChange={(search) => set({ search })} />
        <FilterSelect
          label={t('fields.status')}
          all={t('list.allStatuses')}
          value={filters.status}
          options={STATUSES.map((value) => ({ value, label: t(`expense.status.${value}`) }))}
          onChange={(status) => set({ status })}
        />
        <MobileSort
          value={sort}
          options={columns.filter((column) => column.enableSorting).map((column) => ({ value: column.id, label: column.meta.label }))}
          onChange={(next) => set({ sort: next })}
        />
        {can('billing.manage') && <Button variant={matterId ? 'outline' : 'default'} className="ms-auto" onClick={() => setEditing('new')}><PlusIcon />{t('expense.new')}</Button>}
      </FilterBar>
      <ServerTable label={t('tabs.expenses')} query={query} columns={columns} sort={sort} empty={t('expense.empty')} onChange={set} />
      {editing && <ExpenseForm expense={editing === 'new' ? undefined : editing} matterId={matterId} onClose={() => setEditing(undefined)} />}
    </section>
  )
}

const schema = z.object({ matter_id: requiredText, date: requiredDate, description: requiredText, amount: money, tax_category: requiredText })

function ExpenseForm({ expense, matterId, onClose }: { expense?: Expense; matterId?: string; onClose: () => void }) {
  const { t } = useTranslation('billing')
  const format = useFormat()
  const save = useSaveExpense(expense?.id)
  const taxes = useTaxOptions()
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      matter_id: expense?.matter.id ?? matterId ?? '',
      date: expense?.date ?? dubaiToday(),
      description: expense?.description ? format.text(expense.description) : '',
      amount: expense?.amount ?? '',
      tax_category: expense?.tax_category ?? '',
    },
  })
  const dialog = useFormSubmit(
    form,
    async (values) => {
      await save.mutateAsync(values)
      toast.success(t('expense.saved'))
    },
    onClose,
  )
  return (
    <FormProvider {...form}>
      <FormDialog title={t(expense ? 'expense.edit' : 'expense.new')} submit={t('expense.save')} {...dialog} onClose={onClose}>
        {!matterId && <MatterField />}
        <TextField name="description" label={t('fields.description')} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField name="date" label={t('fields.date')} type="date" script="code" />
          <MoneyField name="amount" label={t('fields.amount')} />
          <SelectField key={taxes.length} name="tax_category" label={t('fields.taxCategory')} options={taxes} />
        </div>
      </FormDialog>
    </FormProvider>
  )
}
