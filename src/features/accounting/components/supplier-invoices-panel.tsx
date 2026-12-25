import { zodResolver } from '@hookform/resolvers/zod'
import { BanIcon, CircleCheckIcon, ClockAlertIcon, HourglassIcon, PaperclipIcon, PencilIcon, PlusIcon, WalletIcon, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { FormProvider, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'
import { MoneyField, SelectField, TextField } from '@/components/common/fields'
import { FileField } from '@/components/common/file-field'
import { FilterBar, FilterSelect, MobileSort, SearchBox } from '@/components/common/filter-bar'
import { FormDialog } from '@/components/common/form-dialog'
import { Money, Ref } from '@/components/common/money'
import { Note } from '@/components/common/note'
import { ReasonDialog } from '@/components/common/reason-dialog'
import { ServerTable } from '@/components/common/server-table'
import { StatusBadge, type Tone } from '@/components/common/status-badge'
import type { DataColumn } from '@/components/common/table-columns'
import { Button } from '@/components/ui/button'
import { useCan } from '@/features/auth/hooks'
import { useTaxOptions } from '@/features/billing/use-tax-options'
import { dubaiToday } from '@/lib/today'
import { useDownload } from '@/lib/use-download'
import { useFormSubmit } from '@/lib/use-form-submit'
import { useFormat } from '@/lib/use-format'
import { useList } from '@/lib/use-list-state'
import { message, money, optionalDate, requiredDate, requiredText, text } from '@/lib/validation'
import { accountingApi } from '../api'
import { usePaySupplierInvoice, useRefuseSupplierInvoice, useSaveSupplierInvoice, useSupplierInvoices } from '../hooks'
import type { StoredFile, SupplierInvoice } from '../types'
import { useAccountOptions } from '../use-accounts'
import { ExpenseTotals } from './expense-totals'

const FILTERS = ['search', 'status'] as const
const STATUSES = ['open', 'overdue', 'paid', 'refused'] as const
const LOOK: Record<(typeof STATUSES)[number], { tone: Tone; icon: LucideIcon }> = {
  open: { tone: 'warning', icon: HourglassIcon },
  overdue: { tone: 'danger', icon: ClockAlertIcon },
  paid: { tone: 'success', icon: CircleCheckIcon },
  refused: { tone: 'neutral', icon: BanIcon },
}

type Choice = { kind: 'edit' | 'pay' | 'refuse'; invoice: SupplierInvoice }

/** Invoices the firm receives, until they are paid or refused. */
export function SupplierInvoicesPanel() {
  const { t } = useTranslation('accounting')
  const format = useFormat()
  const can = useCan()
  const { filters, sort = '-issued_on', page, filtered, set, reset } = useList(FILTERS)
  const [adding, setAdding] = useState(false)
  const [choice, setChoice] = useState<Choice>()
  const close = () => setChoice(undefined)
  const query = useSupplierInvoices({ ...filters, sort, page })
  const columns: DataColumn<SupplierInvoice>[] = [
    {
      id: 'supplier', meta: { label: t('supplierInvoices.supplier') }, enableSorting: true,
      cell: ({ row: { original } }) => (
        <span className="grid justify-items-start whitespace-normal">
          <bdi className="font-medium">{original.supplier}</bdi>
          <span className="text-muted-foreground">{t('expenses.fromInvoice', { number: `\u2066${original.number}\u2069` })}</span>
          <span className="text-muted-foreground"><Ref>{original.id}</Ref></span>
        </span>
      ),
    },
    { id: 'issued_on', meta: { label: t('supplierInvoices.issued') }, enableSorting: true, cell: ({ row }) => format.date(row.original.issued_on) },
    { id: 'due_on', meta: { label: t('supplierInvoices.due') }, enableSorting: true, cell: ({ row }) => (row.original.due_on ? format.date(row.original.due_on) : '—') },
    {
      id: 'status', meta: { label: t('fields.status') }, enableSorting: false,
      cell: ({ row: { original } }) => {
        const status = original.overdue ? 'overdue' : original.status
        return (
          <span className="grid justify-items-start gap-1 whitespace-normal">
            <StatusBadge {...LOOK[status]}>{t(`supplierInvoices.status.${status}`)}</StatusBadge>
            {original.refused && <bdi className="text-xs text-muted-foreground">{format.text(original.refused.reason)}</bdi>}
            {original.expense_id && (
              <Link to={`/accounting?tab=expenses&search=${original.expense_id}`} className="text-xs text-primary underline-offset-4 hover:underline">
                {t('supplierInvoices.expense')} <Ref>{original.expense_id}</Ref>
              </Link>
            )}
          </span>
        )
      },
    },
    {
      id: 'file', meta: { label: t('supplierInvoices.file') }, enableSorting: false,
      cell: ({ row: { original } }) => original.file
        ? <FileButton id={original.id} file={original.file} />
        : <span className="text-muted-foreground">{t('supplierInvoices.noFile')}</span>,
    },
    {
      id: 'total', meta: { label: t('expenses.total'), align: 'end' }, enableSorting: true,
      cell: ({ row: { original } }) => (
        <span className="grid justify-items-end">
          <Money value={original.total} />
          <span className="text-xs text-muted-foreground">{t('expenses.vat')} <Money value={original.vat} /></span>
        </span>
      ),
    },
    ...(can('accounting.manage') ? [{
      id: 'actions', meta: { label: '' }, enableSorting: false,
      cell: ({ row: { original: invoice } }) => (
        <span className="inline-flex items-center gap-1">
          {invoice.can.pay && <Button variant="outline" size="sm" aria-label={t('supplierInvoices.payOf', { id: invoice.id })} onClick={() => setChoice({ kind: 'pay', invoice })}><WalletIcon />{t('supplierInvoices.pay')}</Button>}
          {invoice.can.edit && <Button variant="ghost" size="icon-sm" aria-label={t('supplierInvoices.editOf', { id: invoice.id })} onClick={() => setChoice({ kind: 'edit', invoice })}><PencilIcon /></Button>}
          {invoice.can.refuse && <Button variant="ghost" size="icon-sm" aria-label={t('supplierInvoices.refuseOf', { id: invoice.id })} onClick={() => setChoice({ kind: 'refuse', invoice })}><BanIcon /></Button>}
        </span>
      ),
    }] satisfies DataColumn<SupplierInvoice>[] : []),
  ]
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <Note>{t('supplierInvoices.note')}</Note>
      <section aria-label={t('tabs.supplierInvoices')} className="min-w-0 rounded-lg border bg-card">
        <FilterBar filtered={filtered} onReset={reset}>
          <SearchBox label={t('supplierInvoices.search')} value={filters.search} onChange={(search) => set({ search })} />
          <FilterSelect
            label={t('fields.status')}
            all={t('journal.allStatuses')}
            value={filters.status}
            options={STATUSES.map((value) => ({ value, label: t(`supplierInvoices.status.${value}`) }))}
            onChange={(status) => set({ status })}
          />
          <MobileSort value={sort} options={columns.filter((column) => column.enableSorting).map((column) => ({ value: column.id, label: column.meta.label }))} onChange={(next) => set({ sort: next })} />
          {can('accounting.manage') && <Button className="ms-auto" onClick={() => setAdding(true)}><PlusIcon />{t('supplierInvoices.new')}</Button>}
        </FilterBar>
        <ServerTable label={t('tabs.supplierInvoices')} query={query} columns={columns} sort={sort} empty={t('supplierInvoices.empty')} onChange={set} />
      </section>
      {adding && <InvoiceDialog onClose={() => setAdding(false)} />}
      {choice?.kind === 'edit' && <InvoiceDialog invoice={choice.invoice} onClose={close} />}
      {choice?.kind === 'pay' && <PayDialog invoice={choice.invoice} onClose={close} />}
      {choice?.kind === 'refuse' && <RefuseDialog invoice={choice.invoice} onClose={close} />}
    </div>
  )
}

function FileButton({ id, file }: { id: string; file: StoredFile }) {
  const { t } = useTranslation('accounting')
  const { busy, download } = useDownload()
  return (
    <Button variant="outline" size="sm" disabled={busy} aria-label={t('supplierInvoices.download', { id })} onClick={() => void download(accountingApi.supplierInvoiceFile(id), file.file_name)}>
      <PaperclipIcon />{t('supplierInvoices.file')}
    </Button>
  )
}

const invoiceSchema = z.object({
  supplier: requiredText,
  trn: text.refine((v) => !v || /^\d{15}$/.test(v), message('trn')),
  number: requiredText,
  issued_on: requiredDate,
  due_on: optionalDate,
  net: money,
  tax_category: requiredText,
  vat: text.refine((v) => !v || /^\d{1,12}(\.\d{1,2})?$/.test(v), message('money')),
  file: z.instanceof(File).nullable(),
})

function InvoiceDialog({ invoice, onClose }: { invoice?: SupplierInvoice; onClose: () => void }) {
  const { t } = useTranslation('accounting')
  const save = useSaveSupplierInvoice(invoice?.id)
  const taxes = useTaxOptions()
  const form = useForm({
    resolver: zodResolver(invoiceSchema),
    defaultValues: {
      supplier: invoice?.supplier ?? '', trn: invoice?.trn ?? '', number: invoice?.number ?? '', issued_on: invoice?.issued_on ?? '', due_on: invoice?.due_on ?? '',
      net: invoice?.net ?? '', tax_category: invoice?.tax_category ?? '', vat: invoice?.vat_typed ?? '', file: null,
    },
  })
  const dialog = useFormSubmit(form, async (values) => {
    await save.mutateAsync(values)
    toast.success(t('supplierInvoices.saved'))
  }, onClose)
  return (
    <FormProvider {...form}>
      <FormDialog title={t(invoice ? 'supplierInvoices.edit' : 'supplierInvoices.new')} submit={t('supplierInvoices.save')} {...dialog} onClose={onClose}>
        <TextField name="supplier" label={t('supplierInvoices.supplier')} />
        <TextField name="trn" label={t('supplierInvoices.trn')} hint={t('supplierInvoices.trnHint')} script="code" inputMode="numeric" optional />
        <TextField name="number" label={t('supplierInvoices.number')} script="code" />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField name="issued_on" label={t('supplierInvoices.issued')} type="date" script="code" />
          <TextField name="due_on" label={t('supplierInvoices.due')} type="date" script="code" optional />
          <MoneyField name="net" label={t('expenses.net')} />
          <SelectField name="tax_category" label={t('expenses.tax')} options={taxes} />
        </div>
        <MoneyField name="vat" label={t('supplierInvoices.vatOnInvoice')} hint={t('supplierInvoices.vatOnInvoiceHint')} optional />
        <ExpenseTotals date="issued_on" />
        <FileField name="file" label={t('supplierInvoices.file')} optional />
        {invoice?.file && <p className="-mt-2 text-sm text-muted-foreground">{t('supplierInvoices.fileKept', { name: `\u2068${invoice.file.file_name}\u2069` })}</p>}
      </FormDialog>
    </FormProvider>
  )
}

const paymentSchema = z.object({ date: requiredDate, description: requiredText, account_id: requiredText, paid_from: requiredText, reference: text })

function PayDialog({ invoice, onClose }: { invoice: SupplierInvoice; onClose: () => void }) {
  const { t } = useTranslation('accounting')
  const format = useFormat()
  const pay = usePaySupplierInvoice(invoice.id)
  const kinds = useAccountOptions('expense')
  const sources = useAccountOptions('payment')
  const number = `\u2066${invoice.number}\u2069`
  const form = useForm({
    resolver: zodResolver(paymentSchema),
    defaultValues: { date: dubaiToday(), description: t('expenses.fromInvoice', { number }), account_id: '', paid_from: '', reference: '' },
  })
  const dialog = useFormSubmit(form, async (values) => {
    await pay.mutateAsync(values)
    toast.success(t('supplierInvoices.payDone'))
  }, onClose)
  return (
    <FormProvider {...form}>
      <FormDialog
        title={t('supplierInvoices.payTitle')}
        description={t('supplierInvoices.payText', { supplier: `\u2068${invoice.supplier}\u2069`, number, total: `\u2066${format.money(invoice.total)}\u2069` })}
        submit={t('supplierInvoices.paySave')}
        {...dialog}
        onClose={onClose}
      >
        <TextField name="description" label={t('fields.description')} />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField name="account_id" label={t('expenses.kind')} options={kinds} />
          <SelectField name="paid_from" label={t('expenses.paidFrom')} options={sources} />
          <TextField name="date" label={t('fields.date')} type="date" script="code" />
          <TextField name="reference" label={t('fields.reference')} script="code" optional />
        </div>
      </FormDialog>
    </FormProvider>
  )
}

function RefuseDialog({ invoice, onClose }: { invoice: SupplierInvoice; onClose: () => void }) {
  const { t } = useTranslation('accounting')
  const refuse = useRefuseSupplierInvoice(invoice.id)
  return (
    <ReasonDialog
      title={t('supplierInvoices.refuseTitle')}
      description={t('supplierInvoices.refuseText')}
      submit={t('supplierInvoices.refuse')}
      destructive
      onSubmit={async (reason) => {
        await refuse.mutateAsync(reason)
        toast.success(t('supplierInvoices.refuseDone'))
      }}
      onClose={onClose}
    />
  )
}
