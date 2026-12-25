import { MailIcon, PhoneIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Money } from '@/components/common/money'
import { PageHeader } from '@/components/common/page-header'
import { QueryView } from '@/components/common/states'
import { RowsSkeleton, Widget } from '@/components/common/widget'
import { useFormat } from '@/lib/use-format'
import { DocumentRows, HearingRows, InvoiceRows } from '../components/portal-parts'
import { usePortalDocuments, usePortalInvoices, usePortalSummary } from '../hooks'

export function PortalHomePage() {
  const { t } = useTranslation('portal')
  const format = useFormat()
  const summary = usePortalSummary()
  const more = (to: string, label: string) => <Link to={to} aria-label={`${t('home.all')}: ${label}`} className="shrink-0 text-sm text-primary underline-offset-4 hover:underline">{t('home.all')}</Link>
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <PageHeader title={t('title')} description={summary.data && t('welcome', { name: format.text(summary.data.client) })} />
      <QueryView query={summary} skeleton={<RowsSkeleton />}>
        {(data) => (
          <>
            <section aria-label={t('home.summary')} className="overflow-hidden rounded-lg border bg-card">
              <dl className="-m-px flex flex-wrap gap-px bg-border p-px *:min-w-[calc(50%-1px)] *:flex-1 md:*:min-w-0">
                {[
                  { label: t('home.openMatters'), value: format.number(data.open_matters), to: '/portal/matters' },
                  { label: t('home.documents'), value: format.number(data.documents), to: '/portal/documents' },
                  { label: t('home.outstanding'), value: <Money value={data.outstanding} />, to: '/portal/invoices' },
                  { label: t('home.overdue'), value: format.number(data.overdue_invoices), to: '/portal/invoices?status=overdue' },
                ].map((item) => (
                  <div key={item.label} className="flex flex-col gap-1 bg-card p-4">
                    <dt className="text-sm text-muted-foreground">{item.label}</dt>
                    <dd className="text-lg font-semibold"><Link to={item.to} className="underline-offset-4 hover:underline">{item.value}</Link></dd>
                  </div>
                ))}
              </dl>
            </section>
            {data.held !== '0.00' && (
              <section aria-label={t('home.held')} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 rounded-lg border border-t-4 border-t-brand bg-card p-4">
                <div><h2 className="font-semibold">{t('home.held')}</h2><p className="text-sm text-muted-foreground">{t('home.heldNote')}</p></div>
                <p className="text-lg font-semibold"><Money value={data.held} /></p>
              </section>
            )}
            <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 md:grid-cols-2 lg:gap-6">
              <Widget title={t('home.nextHearing')}><HearingRows showMatter hearings={data.next_hearing ? [data.next_hearing] : []} /></Widget>
              <Widget title={t('home.contact')} description={format.text(data.firm.name)}>
                <ul className="grid gap-2 border-t px-4 py-3 text-sm">
                  <li className="flex items-center gap-2"><PhoneIcon aria-hidden className="size-4 text-muted-foreground" /><a href={`tel:${data.firm.phone.replaceAll(' ', '')}`} className="text-primary underline-offset-4 hover:underline"><bdi dir="ltr">{data.firm.phone}</bdi></a></li>
                  <li className="flex items-center gap-2"><MailIcon aria-hidden className="size-4 text-muted-foreground" /><a href={`mailto:${data.firm.email}`} className="text-primary underline-offset-4 hover:underline"><bdi dir="ltr">{data.firm.email}</bdi></a></li>
                </ul>
              </Widget>
            </div>
          </>
        )}
      </QueryView>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 md:grid-cols-2 lg:gap-6">
        <Widget title={t('home.recentInvoices')} action={more('/portal/invoices', t('home.recentInvoices'))}>
          <QueryView query={usePortalInvoices({})} skeleton={<RowsSkeleton />}>{(list) => <InvoiceRows invoices={list.data.slice(0, 3)} />}</QueryView>
        </Widget>
        <Widget title={t('home.recentDocuments')} action={more('/portal/documents', t('home.recentDocuments'))}>
          <QueryView query={usePortalDocuments({})} skeleton={<RowsSkeleton />}>{(list) => <DocumentRows documents={list.data.slice(0, 3)} />}</QueryView>
        </Widget>
      </div>
    </div>
  )
}
