import { SettingsIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { FilterBar, FilterSelect, MobileSort, SearchBox } from '@/components/common/filter-bar'
import { Money, Ref } from '@/components/common/money'
import { Notice } from '@/components/common/notice'
import { ServerTable } from '@/components/common/server-table'
import type { DataColumn } from '@/components/common/table-columns'
import { Button } from '@/components/ui/button'
import { useCan } from '@/features/auth/hooks'
import { EInvoiceBadge } from '@/features/billing/components/badges'
import { dubaiToday } from '@/lib/today'
import type { IsoDate } from '@/lib/types'
import { useFormat } from '@/lib/use-format'
import { useList } from '@/lib/use-list-state'
import { useEInvoices } from '../hooks'
import { E_INVOICE_FILTERS, type EInvoiceItem } from '../types'

const FILTERS = ['search', 'status', 'kind'] as const
/** What somebody still has to do something about. */
const COUNTS = ['not_sent', 'late', 'pending', 'rejected'] as const

/** Everything that was issued, by what happened to it as an e-invoice. */
export function EInvoicesPanel() {
  const { t } = useTranslation(['einvoicing', 'billing'])
  const format = useFormat()
  const { filters, sort = '-issued_on', page, filtered, set, reset } = useList(FILTERS)
  const query = useEInvoices({ ...filters, sort, page })
  const meta = query.data?.meta
  const nameOf = (value: (typeof E_INVOICE_FILTERS)[number]) => (value === 'late' ? t('list.late') : t(`billing:eInvoice.${value}`))
  const columns: DataColumn<EInvoiceItem>[] = [
    {
      id: 'id', meta: { label: t('fields.number') }, enableSorting: true,
      cell: ({ row: { original } }) => (
        <span className="grid">
          <Link to={`/billing/e-invoices/${original.id}`} className="font-medium underline-offset-4 hover:underline"><Ref>{original.id}</Ref></Link>
          <span className="text-muted-foreground">{t(`kind.${original.kind}`)}</span>
        </span>
      ),
    },
    { id: 'client', meta: { label: t('fields.client') }, enableSorting: true, cell: ({ row }) => <span className="whitespace-normal">{format.text(row.original.client.name)}</span> },
    { id: 'issued_on', meta: { label: t('fields.issued') }, enableSorting: true, cell: ({ row }) => format.date(row.original.issued_on) },
    { id: 'status', meta: { label: t('fields.status') }, enableSorting: false, cell: ({ row }) => <EInvoiceBadge status={row.original.status} /> },
    {
      id: 'send_by', meta: { label: t('fields.sendBy') }, enableSorting: true,
      cell: ({ row: { original } }) => original.send_by ? (
        <span className="grid">
          {format.date(original.send_by)}
          {original.late && <span className="text-destructive">{t('list.late')}</span>}
        </span>
      ) : '—',
    },
    {
      id: 'sent', meta: { label: t('fields.sent') }, enableSorting: false,
      cell: ({ row: { original } }) => original.sent_on ? (
        <span className="grid">
          {format.date(original.sent_on)}
          <span className="text-muted-foreground"><Ref>{original.reference}</Ref></span>
        </span>
      ) : '—',
    },
    { id: 'total', meta: { label: t('fields.total'), align: 'end' }, enableSorting: true, cell: ({ row }) => <Money value={row.original.total} /> },
  ]
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <NotConnected />
      {meta && <StartNotice starts={meta.starts_on} />}
      <section aria-label={t('billing:tabs.eInvoices')} className="min-w-0 rounded-lg border bg-card">
        <div role="group" aria-label={t('list.only')} className="flex flex-wrap gap-2 border-b p-3">
          {COUNTS.map((key) => {
            const chosen = filters.status === key
            return (
              <Button key={key} size="sm" variant={chosen ? 'secondary' : 'outline'} aria-pressed={chosen} onClick={() => set({ status: chosen ? '' : key })}>
                {nameOf(key)}
                <span className="font-semibold tabular-nums">{meta ? format.number(meta.counts[key]) : '…'}</span>
              </Button>
            )
          })}
        </div>
        <FilterBar filtered={filtered} onReset={reset}>
          <SearchBox label={t('list.search')} value={filters.search} onChange={(search) => set({ search })} />
          <FilterSelect
            label={t('fields.status')}
            all={t('list.allStatuses')}
            value={filters.status}
            options={E_INVOICE_FILTERS.map((value) => ({ value, label: nameOf(value) }))}
            onChange={(status) => set({ status })}
          />
          <FilterSelect
            label={t('fields.kind')}
            all={t('list.allKinds')}
            value={filters.kind}
            options={(['invoice', 'credit_note'] as const).map((value) => ({ value, label: t(`kind.${value}`) }))}
            onChange={(kind) => set({ kind })}
          />
          <MobileSort
            value={sort}
            options={columns.filter((column) => column.enableSorting).map((column) => ({ value: column.id, label: column.meta.label }))}
            onChange={(next) => set({ sort: next })}
          />
        </FilterBar>
        <ServerTable label={t('billing:tabs.eInvoices')} query={query} columns={columns} sort={sort} empty={t('list.empty')} onChange={set} />
      </section>
    </div>
  )
}

/** Said wherever a status can be recorded, so nobody thinks that this system sends anything. */
export function NotConnected() {
  const { t } = useTranslation('einvoicing')
  return <Notice tone="info" title={t('notice')}><p className="text-muted-foreground">{t('noticeText')}</p></Notice>
}

function StartNotice({ starts }: { starts: IsoDate | null }) {
  const { t } = useTranslation('einvoicing')
  const format = useFormat()
  const can = useCan()
  if (starts && starts <= dubaiToday()) return null
  return (
    <Notice
      tone="warning"
      title={starts ? t('start.ahead', { date: format.date(starts) }) : t('start.none')}
      action={can('settings.view') && <Button asChild variant="outline" size="sm"><Link to="/settings?tab=e_invoicing"><SettingsIcon />{t('start.settings')}</Link></Button>}
    />
  )
}
