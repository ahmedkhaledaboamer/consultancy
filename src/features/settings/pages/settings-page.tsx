import { useTranslation } from 'react-i18next'
import { PageHeader } from '@/components/common/page-header'
import { UrlTabs } from '@/components/common/url-tabs'
import { EInvoicingPanel } from '../components/e-invoicing-panel'
import { FirmPanel } from '../components/firm-panel'
import { HistoryPanel } from '../components/history-panel'
import { RolesPanel } from '../components/roles-panel'
import { TaxPanel } from '../components/tax-panel'
import { TemplatesPanel } from '../components/templates-panel'
import { UsersPanel } from '../components/users-panel'

export function SettingsPage() {
  const { t } = useTranslation('settings')
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <PageHeader title={t('title')} description={t('description')} />
      <UrlTabs
        lists
        label={t('tabs.label')}
        tabs={[
          { key: 'users', label: t('tabs.users'), content: <UsersPanel /> },
          { key: 'roles', label: t('tabs.roles'), content: <RolesPanel /> },
          { key: 'tax', label: t('tabs.tax'), content: <TaxPanel /> },
          { key: 'e_invoicing', label: t('tabs.e_invoicing'), content: <EInvoicingPanel /> },
          { key: 'templates', label: t('tabs.templates'), content: <TemplatesPanel /> },
          { key: 'firm', label: t('tabs.firm'), content: <FirmPanel /> },
          { key: 'history', label: t('tabs.history'), content: <HistoryPanel /> },
        ]}
      />
    </div>
  )
}
