import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { Ref } from '@/components/common/money'
import { Bilingual, PrintField, PrintSheet } from '@/components/common/print-sheet'
import { PageLoader, QueryView } from '@/components/common/states'
import { Parties, SheetFooter, SheetHeader, SheetLines, SheetTotals } from '@/features/billing/components/print-parts'
import { useBoth } from '@/lib/use-both'
import { useFormat } from '@/lib/use-format'
import { usePortalInvoice } from '../hooks'

/** The client's copy: the same document as the firm prints, with recorded time added up. */
export function PortalInvoicePrintPage() {
  const id = useParams().id!
  const { t } = useTranslation('billing')
  const both = useBoth('billing')
  const format = useFormat()
  return (
    <QueryView page query={usePortalInvoice(id)} skeleton={<PageLoader />}>
      {(invoice) => (
        <PrintSheet title={`${t('print.taxInvoice')} ${invoice.id}`} back={`/portal/invoices/${invoice.id}`}>
          <SheetHeader firm={invoice.firm} title={both('print.taxInvoice')}>
            <PrintField label={both('print.invoiceNumber')}><Ref>{invoice.id}</Ref></PrintField>
            <PrintField label={both('print.issueDate')}>{format.date(invoice.issued_on)}</PrintField>
            <PrintField label={both('print.supplyDate')}>{format.date(invoice.supply_date)}</PrintField>
            <PrintField label={both('print.dueDate')}>{format.date(invoice.due_on)}</PrintField>
          </SheetHeader>
          <Parties firm={invoice.firm} client={invoice.client} />
          <p className="pb-4"><span className="print-muted"><Bilingual text={both('print.matter')} />:</span> <Bilingual text={invoice.matter.title} /> (<Ref>{invoice.matter.id}</Ref>)</p>
          <SheetLines lines={invoice.lines} hidden={both('invoice.hidden')} />
          <SheetTotals
            totals={invoice.totals}
            extra={[
              ...(invoice.paid === '0.00' ? [] : [{ label: both('totals.paid'), value: invoice.paid }]),
              ...(invoice.credited === '0.00' ? [] : [{ label: both('totals.credited'), value: invoice.credited }]),
              { label: both('totals.balance'), value: invoice.balance },
            ]}
          />
          <SheetFooter firm={invoice.firm} bank />
        </PrintSheet>
      )}
    </QueryView>
  )
}
