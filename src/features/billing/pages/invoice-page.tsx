import { BanIcon, PencilIcon, PrinterIcon, ReceiptTextIcon, SendIcon, Undo2Icon, WalletIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'
import { ActionDialog } from '@/components/common/action-dialog'
import { DetailsList } from '@/components/common/details-list'
import { MatterLink } from '@/components/common/matter-link'
import { Money, Ref } from '@/components/common/money'
import { Note } from '@/components/common/note'
import { ReasonDialog } from '@/components/common/reason-dialog'
import { QueryView } from '@/components/common/states'
import { StatusBadge } from '@/components/common/status-badge'
import { RowsSkeleton, Widget } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { useFormat } from '@/lib/use-format'
import { InvoiceStatusBadge } from '../components/badges'
import { EInvoiceLink } from '../components/e-invoice-link'
import { CreditDialog, PaymentDialog } from '../components/invoice-dialogs'
import { LinesTable } from '../components/lines-table'
import { TotalsList } from '../components/totals'
import { useCancelInvoice, useInvoice, useIssueInvoice } from '../hooks'
import type { Invoice } from '../types'

export function InvoicePage() {
  const id = useParams().id!
  return (
    <QueryView page query={useInvoice(id)} skeleton={<RowsSkeleton />}>
      {(invoice) => <InvoiceView key={invoice.id} invoice={invoice} />}
    </QueryView>
  )
}

function InvoiceView({ invoice }: { invoice: Invoice }) {
  const { t } = useTranslation(['billing', 'common'])
  const format = useFormat()
  const [dialog, setDialog] = useState<'issue' | 'cancel' | 'pay' | 'credit'>()
  const issue = useIssueInvoice(invoice.id)
  const cancel = useCancelInvoice(invoice.id)
  const close = () => setDialog(undefined)
  const { can, status } = invoice
  const isDraft = status === 'draft'
  const settled = [
    ...(invoice.paid === '0.00' ? [] : [{ label: t('totals.paid'), value: invoice.paid }]),
    ...(invoice.credited === '0.00' ? [] : [{ label: t('totals.credited'), value: invoice.credited }]),
    ...(isDraft || status === 'cancelled' ? [] : [{ label: t('totals.balance'), value: invoice.balance, strong: true }]),
  ]
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <header className="grid gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm text-muted-foreground">{t('invoice.one')}</p>
            <h1 className="text-2xl font-semibold"><Ref>{invoice.id}</Ref></h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline"><Link to={`/billing/invoices/${invoice.id}/print`}><PrinterIcon />{t('invoice.print')}</Link></Button>
            {can.cancel && <Button variant="outline" onClick={() => setDialog('cancel')}><BanIcon />{t('invoice.cancel')}</Button>}
            {can.edit && <Button asChild variant="outline"><Link to={`/billing/invoices/${invoice.id}/edit`}><PencilIcon />{t('common:actions.edit')}</Link></Button>}
            {can.credit && <Button variant="outline" onClick={() => setDialog('credit')}><Undo2Icon />{t('invoice.credit')}</Button>}
            {can.pay && <Button onClick={() => setDialog('pay')}><WalletIcon />{t('invoice.pay')}</Button>}
            {can.issue && <Button onClick={() => setDialog('issue')}><SendIcon className="rtl:-scale-x-100" />{t('invoice.issue')}</Button>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
          <InvoiceStatusBadge status={status} />
          {status === 'overdue' && <span className="text-destructive">{t('list.late', { count: invoice.days_overdue })}</span>}
          <span className="flex items-center gap-1.5"><span className="text-muted-foreground">{t('fields.eInvoice')}:</span><EInvoiceLink id={invoice.id} status={invoice.e_invoice} issued={invoice.issued_on !== null} /></span>
          <span className="text-muted-foreground">{t('eInvoice.hint')}</span>
        </div>
      </header>
      {isDraft && !can.issue && <Note>{t('invoice.waiting')}</Note>}
      {!isDraft && !invoice.cancelled && <Note tone="locked">{t('invoice.locked')}</Note>}
      {invoice.cancelled && (
        <Note tone="locked">{t('invoice.cancelledBy', { name: format.text(invoice.cancelled.by.name), date: format.date(invoice.cancelled.at), reason: format.text(invoice.cancelled.reason) })}</Note>
      )}
      {invoice.owed_to_client && <Note tone="warning">{t('invoice.owed', { amount: `\u2066${format.money(invoice.owed_to_client)}\u2069` })}</Note>}
      <div className="grid items-start gap-4 lg:gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="grid min-w-0 gap-4 lg:gap-6">
          <Widget title={t('invoice.lines')}>
            <LinesTable lines={invoice.lines} />
            <div className="border-t p-4"><TotalsList totals={invoice.totals} extra={settled} /></div>
          </Widget>
          <Payments invoice={invoice} />
          {invoice.credit_notes.length > 0 && <CreditNotes invoice={invoice} />}
        </div>
        <div className="grid min-w-0 gap-4 lg:gap-6">
          <Widget title={t('invoice.details')}>
            <DetailsList
              items={[
                { label: t('fields.client'), value: <Link to={`/clients/${invoice.client.id}`} className="text-primary underline-offset-4 hover:underline">{format.text(invoice.client.name)}</Link>, wide: true },
                { label: t('fields.matter'), value: <MatterLink matter={invoice.matter} />, wide: true },
                { label: t('fields.issued'), value: invoice.issued_on && format.date(invoice.issued_on) },
                { label: t('fields.due'), value: invoice.due_on && format.date(invoice.due_on) },
                { label: t('fields.supply'), value: format.date(invoice.supply_date) },
                { label: t('fields.terms'), value: format.number(invoice.payment_terms_days) },
                { label: t('fields.paymentMeans'), value: t(`method.${invoice.payment_means}`) },
                { label: t('fields.createdBy'), value: format.text(invoice.created_by.name) },
                ...(invoice.issued_by ? [{ label: t('fields.issuedBy'), value: format.text(invoice.issued_by.name) }] : []),
                ...(format.text(invoice.notes) ? [{ label: t('fields.notes'), value: <bdi>{format.text(invoice.notes)}</bdi>, wide: true }] : []),
              ]}
            />
            {invoice.quotation_id && (
              <p className="border-t px-4 py-3 text-sm">
                <Link to={`/billing/quotations/${invoice.quotation_id}`} className="text-primary underline-offset-4 hover:underline">{t('invoice.fromQuotation', { number: `\u2066${invoice.quotation_id}\u2069` })}</Link>
              </p>
            )}
          </Widget>
          <Widget title={t('invoice.activity')}>
            <ol className="divide-y border-t text-sm">
              {invoice.activity.map((item) => (
                <li key={item.id} className="px-4 py-2.5">
                  <p className="font-medium">{format.text(item.description)}</p>
                  <p className="text-muted-foreground">{format.text(item.actor)} · {format.dateTimeFull(item.created_at)}</p>
                </li>
              ))}
            </ol>
          </Widget>
        </div>
      </div>
      {dialog === 'issue' && (
        <ActionDialog
          title={t('invoice.issueTitle')}
          description={t('invoice.issueDescription')}
          confirm={t('invoice.issue')}
          facts={[
            { label: t('fields.client'), value: format.text(invoice.client.name) },
            { label: t('fields.number'), value: <Ref>{invoice.id}</Ref> },
            { label: t('totals.total'), value: <Money value={invoice.total} /> },
          ]}
          onConfirm={async () => {
            await issue.mutateAsync()
            toast.success(t('invoice.issued'))
          }}
          onClose={close}
        />
      )}
      {dialog === 'cancel' && (
        <ReasonDialog
          title={t('invoice.cancelTitle')}
          description={t('invoice.cancelDescription')}
          submit={t('invoice.cancel')}
          destructive
          onSubmit={async (reason) => {
            await cancel.mutateAsync(reason)
            toast.success(t('invoice.cancelled'))
          }}
          onClose={close}
        />
      )}
      {dialog === 'pay' && <PaymentDialog invoice={invoice} onClose={close} />}
      {dialog === 'credit' && <CreditDialog invoice={invoice} onClose={close} />}
    </div>
  )
}

function Payments({ invoice }: { invoice: Invoice }) {
  const { t } = useTranslation('billing')
  const format = useFormat()
  return (
    <Widget title={t('invoice.payments')}>
      {invoice.payments.length === 0 ? (
        <p className="px-4 pb-4 text-sm text-muted-foreground">{t('invoice.noPayments')}</p>
      ) : (
        <ul className="divide-y border-t text-sm">
          {invoice.payments.map((payment) => (
            <li key={payment.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3">
              <div>
                <p className="flex flex-wrap items-center gap-1.5 font-medium">
                  <Money value={payment.amount} />
                  {payment.reversal && <StatusBadge tone="warning">{t('invoice.reversal')}</StatusBadge>}
                </p>
                <p className="text-muted-foreground">
                  {format.date(payment.paid_on)} · {t(`method.${payment.method}`)} · <Ref>{payment.reference}</Ref> · {format.text(payment.recorded_by.name)}
                </p>
              </div>
              {!payment.reversal && (
                <Button asChild variant="outline" size="sm">
                  <Link to={`/billing/receipts/${payment.id}`} aria-label={t('invoice.receiptOf', { reference: payment.reference })}><ReceiptTextIcon />{t('invoice.receipt')}</Link>
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Widget>
  )
}

function CreditNotes({ invoice }: { invoice: Invoice }) {
  const { t } = useTranslation('billing')
  const format = useFormat()
  return (
    <Widget title={t('invoice.credits')}>
      <ul className="divide-y border-t text-sm">
        {invoice.credit_notes.map((note) => (
          <li key={note.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3">
            <div>
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <Link to={`/billing/credit-notes/${note.id}`} className="font-medium text-primary underline-offset-4 hover:underline"><Ref>{note.id}</Ref></Link>
                <EInvoiceLink id={note.id} status={note.e_invoice} />
              </p>
              <p>{t(`credit.kind.${note.kind}`)}</p>
              <p className="text-muted-foreground">{format.date(note.issued_on)} · {note.reason ? <bdi>{format.text(note.reason)}</bdi> : t('invoice.hidden')}</p>
            </div>
            <Money value={note.total} />
          </li>
        ))}
      </ul>
    </Widget>
  )
}
