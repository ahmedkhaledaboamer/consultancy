import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { MatterName } from '@/components/common/matter-link'
import { Money, Ref } from '@/components/common/money'
import { Bilingual, PrintField, PrintSheet } from '@/components/common/print-sheet'
import { PageLoader, QueryView } from '@/components/common/states'
import type { MatterRef } from '@/lib/types'
import { useBoth } from '@/lib/use-both'
import { useFormat } from '@/lib/use-format'
import { Parties, SheetFooter, SheetHeader, SheetLines, SheetTotals } from '../components/print-parts'
import { useCreditNote, useInvoice, useReceipt } from '../hooks'
import type { CreditNote, Invoice, Receipt } from '../types'

export function InvoicePrintPage() {
  const id = useParams().id!
  return <QueryView page query={useInvoice(id)} skeleton={<PageLoader />}>{(invoice) => <InvoiceSheet invoice={invoice} />}</QueryView>
}

export function CreditNotePage() {
  const id = useParams().id!
  return <QueryView page query={useCreditNote(id)} skeleton={<PageLoader />}>{(note) => <CreditNoteSheet note={note} />}</QueryView>
}

export function ReceiptPage() {
  const id = useParams().id!
  return <QueryView page query={useReceipt(id)} skeleton={<PageLoader />}>{(receipt) => <ReceiptSheet receipt={receipt} />}</QueryView>
}

function MatterLine({ matter }: { matter: MatterRef }) {
  const both = useBoth('billing')
  return (
    <p className="pb-4">
      <span className="print-muted"><Bilingual text={both('print.matter')} />:</span>{' '}
      {matter.restricted ? <MatterName matter={matter} /> : <><Bilingual text={matter.title} /> (<Ref>{matter.id}</Ref>)</>}
    </p>
  )
}

function InvoiceSheet({ invoice }: { invoice: Invoice }) {
  const { t } = useTranslation('billing')
  const both = useBoth('billing')
  const format = useFormat()
  const isDraft = invoice.status === 'draft'
  const issued = !isDraft && !invoice.cancelled
  // Before it is issued the document is not a tax invoice, and it says so.
  const mark = isDraft ? both('print.draft') : invoice.cancelled ? both('print.cancelled') : null
  return (
    <PrintSheet title={`${t('print.taxInvoice')} ${invoice.id}`} back={`/billing/invoices/${invoice.id}`}>
      {mark && <p className="print-mark"><Bilingual text={mark} /></p>}
      <SheetHeader firm={invoice.firm} title={both(issued ? 'print.taxInvoice' : 'invoice.one')}>
        <PrintField label={both('print.invoiceNumber')}><Ref>{invoice.id}</Ref></PrintField>
        <PrintField label={both('print.issueDate')}>{invoice.issued_on ? format.date(invoice.issued_on) : '—'}</PrintField>
        <PrintField label={both('print.supplyDate')}>{format.date(invoice.supply_date)}</PrintField>
        <PrintField label={both('print.dueDate')}>{invoice.due_on ? format.date(invoice.due_on) : '—'}</PrintField>
      </SheetHeader>
      <Parties firm={invoice.firm} client={invoice.client} />
      <MatterLine matter={invoice.matter} />
      <SheetLines lines={invoice.lines} hidden={both('invoice.hidden')} />
      <SheetTotals
        totals={invoice.totals}
        extra={issued ? [
          ...(invoice.paid === '0.00' ? [] : [{ label: both('totals.paid'), value: invoice.paid }]),
          ...(invoice.credited === '0.00' ? [] : [{ label: both('totals.credited'), value: invoice.credited }]),
          { label: both('totals.balance'), value: invoice.balance },
        ] : []}
      />
      {format.text(invoice.notes) && (
        <section className="pt-5">
          <h2 className="font-semibold"><Bilingual text={both('print.notes')} /></h2>
          <p><Bilingual text={invoice.notes} stacked /></p>
        </section>
      )}
      <SheetFooter firm={invoice.firm} bank />
    </PrintSheet>
  )
}

function CreditNoteSheet({ note }: { note: CreditNote }) {
  const { t } = useTranslation('billing')
  const both = useBoth('billing')
  const format = useFormat()
  return (
    <PrintSheet title={`${t('print.taxCreditNote')} ${note.id}`} back={`/billing/invoices/${note.invoice_id}`}>
      <SheetHeader firm={note.firm} title={both('print.taxCreditNote')}>
        <PrintField label={both('print.creditNumber')}><Ref>{note.id}</Ref></PrintField>
        <PrintField label={both('print.issueDate')}>{format.date(note.issued_on)}</PrintField>
        <PrintField label={both('print.originalInvoice')}><Ref>{note.invoice_id}</Ref></PrintField>
        <PrintField label={both('print.originalDate')}>{format.date(note.invoice_issued_on)}</PrintField>
      </SheetHeader>
      <Parties firm={note.firm} client={note.client} />
      <MatterLine matter={note.matter} />
      <p className="pb-4"><span className="print-muted"><Bilingual text={both('print.reason')} />:</span> <Bilingual text={note.reason ?? both('invoice.hidden')} /></p>
      <SheetLines lines={note.lines} hidden={both('invoice.hidden')} />
      <SheetTotals
        totals={note.totals}
        extra={[{ label: both('print.invoicedValue'), value: note.invoiced_net }, { label: both('print.correctValue'), value: note.correct_net }]}
      />
      <SheetFooter firm={note.firm} />
    </PrintSheet>
  )
}

function ReceiptSheet({ receipt }: { receipt: Receipt }) {
  const { t } = useTranslation('billing')
  const both = useBoth('billing')
  const format = useFormat()
  return (
    <PrintSheet title={`${t('print.receipt')} ${receipt.id}`} back={`/billing/invoices/${receipt.invoice.id}`}>
      <SheetHeader firm={receipt.firm} title={both('print.receipt')}>
        <PrintField label={both('print.receiptNumber')}><Ref>{receipt.id}</Ref></PrintField>
        <PrintField label={both('print.paymentDate')}>{format.date(receipt.paid_on)}</PrintField>
        <PrintField label={both('print.forInvoice')}><Ref>{receipt.invoice.id}</Ref></PrintField>
      </SheetHeader>
      <Parties firm={receipt.firm} client={receipt.client} />
      <dl className="grid gap-2 border-t pt-5">
        <PrintField label={both('print.receivedFrom')}><Bilingual text={receipt.client.name} /></PrintField>
        <PrintField label={both('print.method')}><Bilingual text={both(`method.${receipt.method}`)} /></PrintField>
        <PrintField label={both('print.reference')}><Ref>{receipt.reference}</Ref></PrintField>
        <PrintField label={both('print.invoiceTotal')}><Money value={receipt.invoice.total} /></PrintField>
        <PrintField total label={both('print.amountReceived')}><Money value={receipt.amount} /></PrintField>
        <PrintField label={both('print.balanceAfter')}><Money value={receipt.invoice.balance_after} /></PrintField>
      </dl>
      {receipt.method === 'client_funds' && <p className="pt-4"><Bilingual text={both(receipt.reversal ? 'print.reversalNote' : 'print.fundsNote')} stacked /></p>}
      <SheetFooter firm={receipt.firm} />
    </PrintSheet>
  )
}
