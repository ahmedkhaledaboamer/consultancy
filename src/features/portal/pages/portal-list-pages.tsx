import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Pagination } from '@/components/common/data-table'
import { FilterSelect, SearchBox } from '@/components/common/filter-bar'
import { PageHeader } from '@/components/common/page-header'
import { EmptyState, QueryView } from '@/components/common/states'
import { RowsSkeleton } from '@/components/common/widget'
import { useFormat } from '@/lib/use-format'
import { useList } from '@/lib/use-list-state'
import { DocumentRows, InvoiceRows, PortalMatterBadge } from '../components/portal-parts'
import { usePortalDocuments, usePortalInvoices, usePortalMatters } from '../hooks'
import { PORTAL_INVOICE_STATUSES } from '../types'

export function PortalMattersPage() {
  const { t } = useTranslation('portal')
  const format = useFormat()
  const { page, set } = useList([] as const)
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <PageHeader title={t('matters.title')} />
      <section aria-label={t('matters.title')} className="rounded-lg border bg-card">
        <QueryView query={usePortalMatters({ page })} skeleton={<div className="pt-4"><RowsSkeleton /></div>} isEmpty={(list) => list.data.length === 0} empty={<EmptyState title={t('matters.empty')} className="py-12" />}>
          {(list) => (
            <>
              <ul className="divide-y text-sm">
                {list.data.map((matter) => (
                  <li key={matter.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1.5 px-4 py-3.5">
                    <div className="min-w-0">
                      <Link to={`/portal/matters/${matter.id}`} className="text-base font-medium text-primary underline-offset-4 hover:underline">{format.text(matter.title)}</Link>
                      <p className="text-muted-foreground">{t('matters.consultant')}: {format.text(matter.consultant)} · {t('matters.opened')} {format.date(matter.opened_on)}</p>
                    </div>
                    <PortalMatterBadge status={matter.status} />
                  </li>
                ))}
              </ul>
              <Pagination meta={list.meta} onPageChange={(next) => set({ page: String(next) })} />
            </>
          )}
        </QueryView>
      </section>
    </div>
  )
}

export function PortalDocumentsPage() {
  const { t } = useTranslation('portal')
  const { filters, page, set } = useList(['search'] as const)
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <PageHeader title={t('documents.title')} description={t('documents.description')} />
      <section aria-label={t('documents.title')} className="rounded-lg border bg-card">
        <div role="search" className="p-3"><SearchBox label={t('documents.search')} value={filters.search} onChange={(search) => set({ search })} /></div>
        <QueryView query={usePortalDocuments({ ...filters, page })} skeleton={<RowsSkeleton />}>
          {(list) => <><DocumentRows documents={list.data} />{list.data.length > 0 && <Pagination meta={list.meta} onPageChange={(next) => set({ page: String(next) })} />}</>}
        </QueryView>
        <p className="border-t px-4 py-2.5 text-sm text-muted-foreground">{t('documents.wordHint')}</p>
      </section>
    </div>
  )
}

export function PortalInvoicesPage() {
  const { t } = useTranslation('portal')
  const { filters, page, set } = useList(['status'] as const)
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <PageHeader title={t('invoices.title')} />
      <section aria-label={t('invoices.title')} className="rounded-lg border bg-card">
        <div role="search" className="p-3">
          <FilterSelect
            label={t('invoices.filter')}
            all={t('invoices.allStatuses')}
            value={filters.status}
            options={PORTAL_INVOICE_STATUSES.map((value) => ({ value, label: t(`invoices.status.${value}`) }))}
            onChange={(status) => set({ status })}
            className="max-w-56"
          />
        </div>
        <QueryView query={usePortalInvoices({ ...filters, page })} skeleton={<RowsSkeleton />}>
          {(list) => <><InvoiceRows invoices={list.data} />{list.data.length > 0 && <Pagination meta={list.meta} onPageChange={(next) => set({ page: String(next) })} />}</>}
        </QueryView>
      </section>
    </div>
  )
}
