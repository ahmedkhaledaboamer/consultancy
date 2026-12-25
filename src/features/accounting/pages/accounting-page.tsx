import { useTranslation } from 'react-i18next'
import { PageHeader } from '@/components/common/page-header'
import { UrlTabs } from '@/components/common/url-tabs'
import { AccountsPanel } from '../components/accounts-panel'
import { JournalPanel } from '../components/journal-panel'
import { OfficeExpensesPanel } from '../components/office-expenses-panel'
import { PeriodsPanel } from '../components/periods-panel'
import { ReportsPanel } from '../components/reports-panel'
import { SupplierInvoicesPanel } from '../components/supplier-invoices-panel'

export function AccountingPage() {
  const { t } = useTranslation('accounting')
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <PageHeader title={t('title')} description={t('description')} />
      <UrlTabs
        lists
        label={t('tabs.label')}
        tabs={[
          { key: 'accounts', label: t('tabs.accounts'), content: <AccountsPanel /> },
          { key: 'journal', label: t('tabs.journal'), content: <JournalPanel /> },
          { key: 'expenses', label: t('tabs.expenses'), content: <OfficeExpensesPanel /> },
          { key: 'supplier-invoices', label: t('tabs.supplierInvoices'), content: <SupplierInvoicesPanel /> },
          { key: 'reports', label: t('tabs.reports'), content: <ReportsPanel /> },
          { key: 'periods', label: t('tabs.periods'), content: <PeriodsPanel /> },
        ]}
      />
    </div>
  )
}
