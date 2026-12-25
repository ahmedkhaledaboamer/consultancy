import { PrinterIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { DetailsList } from '@/components/common/details-list'
import { Money, Ref } from '@/components/common/money'
import { Notice } from '@/components/common/notice'
import { QueryView } from '@/components/common/states'
import { RowsSkeleton, Widget } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { LinesTable } from '@/features/billing/components/lines-table'
import { TotalsList } from '@/features/billing/components/totals'
import { useFormat } from '@/lib/use-format'
import { PortalInvoiceBadge } from '../components/portal-parts'
import { usePortalInvoice } from '../hooks'
import type { PortalInvoiceDetail } from '../types'

export function PortalInvoicePage() {
  return <QueryView page query={usePortalInvoice(useParams().id!)} skeleton={<RowsSkeleton />}>{(invoice) => <InvoiceView invoice={invoice} />}</QueryView>
}

function InvoiceView({ invoice }: { invoice: PortalInvoiceDetail }) {
  const { t } = useTranslation(['portal', 'billing'])
  const format = useFormat()
  const { bank } = invoice.firm
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground"><Link to="/portal/invoices" className="underline underline-offset-4">{t('nav.invoices')}</Link></p>
          <h1 className="text-2xl font-semibold"><Ref>{invoice.id}</Ref></h1>
          <p className="mt-1.5"><PortalInvoiceBadge status={invoice.status} /></p>
        </div>
        <Button asChild variant="outline"><Link to={`/portal/invoices/${invoice.id}/print`}><PrinterIcon />{t('invoices.print')}</Link></Button>
      </header>
      <section className="rounded-lg border bg-card pt-4">
        <DetailsList
          items={[
            { label: t('invoices.balance'), value: <Money value={invoice.balance} /> },
            { label: t('invoices.due'), value: format.date(invoice.due_on) },
            { label: t('invoices.issued'), value: format.date(invoice.issued_on) },
            { label: t('invoices.matter'), value: <Link to={`/portal/matters/${invoice.matter.id}`} className="text-primary underline-offset-4 hover:underline">{format.text(invoice.matter.title)}</Link> },
          ]}
        />
      </section>
      <Widget title={t('invoices.lines')}>
        <LinesTable lines={invoice.lines} />
        <div className="border-t p-4">
          <TotalsList
            totals={invoice.totals}
            extra={[
              ...(invoice.paid === '0.00' ? [] : [{ label: t('billing:totals.paid'), value: invoice.paid }]),
              ...(invoice.credited === '0.00' ? [] : [{ label: t('billing:totals.credited'), value: invoice.credited }]),
              { label: t('invoices.balance'), value: invoice.balance, strong: true },
            ]}
          />
        </div>
      </Widget>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 md:grid-cols-2 lg:gap-6">
        <Widget title={t('invoices.payments')}>
          {invoice.payments.length === 0 ? <p className="px-4 pb-4 text-sm text-muted-foreground">{t('invoices.noPayments')}</p> : (
            <ul className="divide-y border-t text-sm">
              {invoice.payments.map((payment) => (
                <li key={payment.id} className="flex justify-between gap-4 px-4 py-2.5">
                  <span>{format.date(payment.paid_on)} · {t(`billing:method.${payment.method}`)}</span>
                  <span className="font-medium"><Money value={payment.amount} /></span>
                </li>
              ))}
            </ul>
          )}
        </Widget>
        {invoice.balance !== '0.00' && (
          <Widget title={t('invoices.howToPay')} description={t('invoices.payNote')}>
            {invoice.firm.placeholder && <div className="px-4 pb-4"><Notice tone="warning" title={t('invoices.placeholder')} /></div>}
            <DetailsList
              items={[
                { label: t('invoices.bank'), value: format.text(bank.name) },
                { label: t('invoices.accountName'), value: format.text(bank.account_name) },
                { label: t('invoices.iban'), value: bank.iban, ltr: true },
                { label: t('invoices.swift'), value: bank.swift, ltr: true },
              ]}
            />
          </Widget>
        )}
      </div>
    </div>
  )
}
