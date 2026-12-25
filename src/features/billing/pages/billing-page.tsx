import { useTranslation } from 'react-i18next'
import { PageHeader } from '@/components/common/page-header'
import { UrlTabs } from '@/components/common/url-tabs'
import { EInvoicesPanel } from '@/features/einvoicing/components/e-invoices-panel'
import { AgingTab } from '../components/aging-tab'
import { CreditNotesPanel } from '../components/credit-notes-panel'
import { ExpensesPanel } from '../components/expenses-panel'
import { InvoicesPanel } from '../components/invoices-panel'
import { QuotationsPanel } from '../components/quotations-panel'
import { BillingSummaryTiles } from '../components/summary-tiles'

export function BillingPage() {
  const { t } = useTranslation('billing')
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <PageHeader title={t('title')} description={t('description')} />
      <BillingSummaryTiles />
      <UrlTabs
        lists
        label={t('tabs.label')}
        tabs={[
          { key: 'invoices', label: t('tabs.invoices'), content: <InvoicesPanel /> },
          { key: 'quotations', label: t('tabs.quotations'), content: <QuotationsPanel /> },
          { key: 'expenses', label: t('tabs.expenses'), content: <ExpensesPanel /> },
          { key: 'credits', label: t('tabs.credits'), content: <CreditNotesPanel /> },
          { key: 'e-invoices', label: t('tabs.eInvoices'), content: <EInvoicesPanel /> },
          { key: 'aging', label: t('tabs.aging'), content: <AgingTab /> },
        ]}
      />
    </div>
  )
}
