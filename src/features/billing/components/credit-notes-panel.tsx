import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Money, Ref } from '@/components/common/money'
import { ServerTable } from '@/components/common/server-table'
import type { DataColumn } from '@/components/common/table-columns'
import { useFormat } from '@/lib/use-format'
import { useList } from '@/lib/use-list-state'
import { useCreditNotes } from '../hooks'
import type { CreditNoteItem } from '../types'
import { EInvoiceLink } from './e-invoice-link'

export function CreditNotesPanel() {
  const { t } = useTranslation('billing')
  const format = useFormat()
  const { sort = '-id', page, set } = useList([])
  const columns: DataColumn<CreditNoteItem>[] = [
    {
      id: 'id', meta: { label: t('credit.number') }, enableSorting: true,
      cell: ({ row }) => <Link to={`/billing/credit-notes/${row.original.id}`} className="font-medium underline-offset-4 hover:underline"><Ref>{row.original.id}</Ref></Link>,
    },
    {
      id: 'invoice', meta: { label: t('fields.invoice') }, enableSorting: false,
      cell: ({ row }) => <Link to={`/billing/invoices/${row.original.invoice_id}`} className="text-primary underline-offset-4 hover:underline"><Ref>{row.original.invoice_id}</Ref></Link>,
    },
    { id: 'client', meta: { label: t('fields.client') }, enableSorting: true, cell: ({ row }) => <span className="whitespace-normal">{format.text(row.original.client.name)}</span> },
    { id: 'issued_on', meta: { label: t('fields.issued') }, enableSorting: true, cell: ({ row }) => format.date(row.original.issued_on) },
    {
      id: 'reason', meta: { label: t('fields.reason') }, enableSorting: false,
      cell: ({ row: { original } }) => (
        <span className="grid whitespace-normal">
          {t(`credit.kind.${original.kind}`)}
          <span className="text-muted-foreground">{original.reason ? <bdi>{format.text(original.reason)}</bdi> : t('invoice.hidden')}</span>
        </span>
      ),
    },
    {
      id: 'e_invoice', meta: { label: t('fields.eInvoice') }, enableSorting: false,
      cell: ({ row: { original } }) => <EInvoiceLink id={original.id} status={original.e_invoice} />,
    },
    { id: 'total', meta: { label: t('fields.total'), align: 'end' }, enableSorting: true, cell: ({ row }) => <Money value={row.original.total} /> },
  ]
  return (
    <section aria-label={t('tabs.credits')} className="min-w-0 rounded-lg border bg-card">
      <ServerTable label={t('tabs.credits')} query={useCreditNotes({ sort, page })} columns={columns} sort={sort} empty={t('credit.empty')} onChange={set} />
    </section>
  )
}
