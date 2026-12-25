import { zodResolver } from '@hookform/resolvers/zod'
import { PaperclipIcon, PlusIcon, Undo2Icon } from 'lucide-react'
import { useState } from 'react'
import { FormProvider, useForm, useFormContext, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'
import { MoneyField, SelectField, TextField } from '@/components/common/fields'
import { FileField } from '@/components/common/file-field'
import { FilterBar, FilterSelect, MobileSort, SearchBox } from '@/components/common/filter-bar'
import { FormDialog } from '@/components/common/form-dialog'
import { Money, Ref } from '@/components/common/money'
import { Notice } from '@/components/common/notice'
import { ReasonDialog } from '@/components/common/reason-dialog'
import { ServerTable } from '@/components/common/server-table'
import { StatusBadge } from '@/components/common/status-badge'
import type { DataColumn } from '@/components/common/table-columns'
import { Button } from '@/components/ui/button'
import { useCan } from '@/features/auth/hooks'
import { useTaxOptions } from '@/features/billing/use-tax-options'
import { dubaiToday } from '@/lib/today'
import { useDebounced } from '@/lib/use-debounced'
import { useDownload } from '@/lib/use-download'
import { useFormSubmit } from '@/lib/use-form-submit'
import { useFormat } from '@/lib/use-format'
import { useList } from '@/lib/use-list-state'
import { money, requiredDate, requiredText, text } from '@/lib/validation'
import { accountingApi } from '../api'
import { useCreateExpense, useExpensePreview, useOfficeExpenses, useReverseExpense } from '../hooks'
import type { OfficeExpense, StoredFile } from '../types'
import { useAccountOptions } from '../use-accounts'

const FILTERS = ['search', 'status', 'account'] as const

/** Costs of the office itself. Costs paid for clients stay in billing. */
export function OfficeExpensesPanel() {
  const { t } = useTranslation('accounting')
  const format = useFormat()
  const can = useCan()
  const { filters, sort = '-date', page, filtered, set, reset } = useList(FILTERS)
  const [adding, setAdding] = useState(false)
  const [reversing, setReversing] = useState<OfficeExpense>()
  const query = useOfficeExpenses({ ...filters, sort, page })
  const kinds = useAccountOptions('expense')
  const columns: DataColumn<OfficeExpense>[] = [
    {
      id: 'payee', meta: { label: t('expenses.payee') }, enableSorting: true,
      cell: ({ row: { original } }) => (
        <span className="grid whitespace-normal">
          <bdi className="font-medium">{original.payee}</bdi>
          <bdi className="text-muted-foreground">{format.text(original.description)}</bdi>
          <span className="text-muted-foreground"><Ref>{original.id}</Ref></span>
        </span>
      ),
    },
    { id: 'date', meta: { label: t('fields.date') }, enableSorting: true, cell: ({ row }) => format.date(row.original.date) },
    { id: 'account', meta: { label: t('expenses.kind') }, enableSorting: true, cell: ({ row }) => <span className="whitespace-normal">{format.text(row.original.account.name)}</span> },
    {
      id: 'status', meta: { label: t('fields.status') }, enableSorting: false,
      cell: ({ row: { original } }) => (
        <span className="grid justify-items-start gap-1 whitespace-normal">
          {original.reversed ? <StatusBadge tone="warning" icon={Undo2Icon}>{t('expenses.reversed')}</StatusBadge> : <StatusBadge tone="success">{t('expenses.recorded')}</StatusBadge>}
          {original.reversed && <bdi className="text-xs text-muted-foreground">{format.text(original.reversed.reason)}</bdi>}
        </span>
      ),
    },
    {
      id: 'receipt', meta: { label: t('expenses.receipt') }, enableSorting: false,
      cell: ({ row: { original } }) => (
        <span className="inline-flex items-center gap-1">
          {original.receipt ? <ReceiptButton id={original.id} file={original.receipt} /> : <span className="text-muted-foreground">{t('expenses.noReceipt')}</span>}
        </span>
      ),
    },
    {
      id: 'total', meta: { label: t('expenses.total'), align: 'end' }, enableSorting: true,
      cell: ({ row: { original } }) => (
        <span className="grid justify-items-end">
          <Money value={original.total} />
          <span className="text-xs text-muted-foreground">{t('expenses.vat')} <Money value={original.vat} /></span>
          <Link to={`/accounting/entries/${original.entry_id}`} className="text-xs text-primary underline-offset-4 hover:underline">{t('expenses.entry')} <Ref>{original.entry_id}</Ref></Link>
        </span>
      ),
    },
    {
      id: 'actions', meta: { label: '' }, enableSorting: false,
      cell: ({ row: { original } }) => original.can_reverse && (
        <Button variant="ghost" size="icon-sm" aria-label={t('expenses.reverse', { id: original.id })} onClick={() => setReversing(original)}><Undo2Icon /></Button>
      ),
    },
  ]
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <Notice
        tone="info"
        title={t('expenses.note')}
        action={can('billing.view') && <Button asChild variant="outline" size="sm"><Link to="/billing?tab=expenses">{t('expenses.clientExpenses')}</Link></Button>}
      />
      <section aria-label={t('tabs.expenses')} className="min-w-0 rounded-lg border bg-card">
        <FilterBar filtered={filtered} onReset={reset}>
          <SearchBox label={t('expenses.search')} value={filters.search} onChange={(search) => set({ search })} />
          <FilterSelect label={t('expenses.kind')} all={t('expenses.allKinds')} value={filters.account} options={kinds} onChange={(account) => set({ account })} className="max-w-56" />
          <FilterSelect
            label={t('fields.status')}
            all={t('journal.allStatuses')}
            value={filters.status}
            options={(['recorded', 'reversed'] as const).map((value) => ({ value, label: t(`expenses.${value}`) }))}
            onChange={(status) => set({ status })}
          />
          <MobileSort value={sort} options={columns.filter((column) => column.enableSorting).map((column) => ({ value: column.id, label: column.meta.label }))} onChange={(next) => set({ sort: next })} />
          {can('accounting.manage') && <Button className="ms-auto" onClick={() => setAdding(true)}><PlusIcon />{t('expenses.new')}</Button>}
        </FilterBar>
        <ServerTable label={t('tabs.expenses')} query={query} columns={columns} sort={sort} empty={t('expenses.empty')} onChange={set} />
      </section>
      {adding && <ExpenseDialog onClose={() => setAdding(false)} />}
      {reversing && <ReverseDialog expense={reversing} onClose={() => setReversing(undefined)} />}
    </div>
  )
}

function ReceiptButton({ id, file }: { id: string; file: StoredFile }) {
  const { t } = useTranslation('accounting')
  const { busy, download } = useDownload()
  return (
    <Button variant="outline" size="sm" disabled={busy} aria-label={t('expenses.download', { id })} onClick={() => void download(accountingApi.receipt(id), file.file_name)}>
      <PaperclipIcon />{t('expenses.receipt')}
    </Button>
  )
}

function ReverseDialog({ expense, onClose }: { expense: OfficeExpense; onClose: () => void }) {
  const { t } = useTranslation('accounting')
  const reverse = useReverseExpense(expense.id)
  return (
    <ReasonDialog
      title={t('expenses.reverseTitle')}
      description={t('expenses.reverseText')}
      submit={t('expenses.reverseAction')}
      destructive
      onSubmit={async (reason) => {
        await reverse.mutateAsync(reason)
        toast.success(t('expenses.reversedDone'))
      }}
      onClose={onClose}
    />
  )
}

const schema = z.object({
  payee: requiredText, description: requiredText, date: requiredDate, account_id: requiredText, paid_from: requiredText, reference: text, net: money,
  tax_category: requiredText, receipt: z.instanceof(File).nullable(),
})

function ExpenseDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('accounting')
  const save = useCreateExpense()
  const kinds = useAccountOptions('expense')
  const sources = useAccountOptions('payment')
  const taxes = useTaxOptions()
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: { payee: '', description: '', date: dubaiToday(), account_id: '', paid_from: '', reference: '', net: '', tax_category: '', receipt: null },
  })
  const dialog = useFormSubmit(form, async (values) => {
    await save.mutateAsync(values)
    toast.success(t('expenses.saved'))
  }, onClose)
  return (
    <FormProvider {...form}>
      <FormDialog title={t('expenses.new')} submit={t('expenses.save')} {...dialog} onClose={onClose}>
        <TextField name="payee" label={t('expenses.payee')} />
        <TextField name="description" label={t('fields.description')} />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField name="account_id" label={t('expenses.kind')} options={kinds} />
          <SelectField name="paid_from" label={t('expenses.paidFrom')} options={sources} />
          <TextField name="date" label={t('fields.date')} type="date" script="code" />
          <TextField name="reference" label={t('fields.reference')} script="code" optional />
          <MoneyField name="net" label={t('expenses.net')} />
          <SelectField name="tax_category" label={t('expenses.tax')} options={taxes} />
        </div>
        <ExpenseTotals />
        <FileField name="receipt" label={t('expenses.receipt')} optional />
      </FormDialog>
    </FormProvider>
  )
}

/** VAT and total as the API works them out, for the rate in force on the date. */
function ExpenseTotals() {
  const { t } = useTranslation('accounting')
  const format = useFormat()
  const { control } = useFormContext<{ date: string; net: string; tax_category: string }>()
  const [date, net, tax_category] = useWatch({ control, name: ['date', 'net', 'tax_category'] })
  const settled = JSON.parse(useDebounced(JSON.stringify({ date, net: net.trim(), tax_category }), 300)) as { date: string; net: string; tax_category: string }
  const ready = settled.date !== '' && settled.tax_category !== '' && money.safeParse(settled.net).success
  const { data } = useExpensePreview(settled, ready)
  return (
    <div role="status" className="rounded-lg border bg-muted/50 p-3 text-sm">
      {ready && data ? (
        <dl className="grid gap-1.5">
          <div className="flex justify-between gap-4"><dt className="text-muted-foreground">{t('expenses.vat')} <Ref>{format.number(data.tax_rate)}%</Ref></dt><dd><Money value={data.vat} /></dd></div>
          <div className="flex justify-between gap-4 font-medium"><dt>{t('expenses.total')}</dt><dd><Money value={data.total} /></dd></div>
        </dl>
      ) : <p className="text-muted-foreground">{t('expenses.pendingTotals')}</p>}
      <p className="mt-2 text-xs text-muted-foreground">{t('expenses.vatHint')}</p>
    </div>
  )
}
