import { useTranslation } from 'react-i18next'
import { PageHeader } from '@/components/common/page-header'
import { UrlTabs } from '@/components/common/url-tabs'
import { useCan } from '@/features/auth/hooks'
import { EmployeeDocumentsPanel } from '../components/documents-panel'
import { EmployeesPanel } from '../components/employees-panel'
import { HrSummaryTiles } from '../components/hr-summary'
import { LeavePanel } from '../components/leave-panel'
import { PayrollPanel } from '../components/payroll-panel'

export function HrPage() {
  const { t } = useTranslation('hr')
  const can = useCan()
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <PageHeader title={t('title')} description={t('description')} />
      <HrSummaryTiles />
      <UrlTabs
        lists
        label={t('tabs.label')}
        tabs={[
          { key: 'employees', label: t('tabs.employees'), content: <EmployeesPanel /> },
          { key: 'documents', label: t('tabs.documents'), content: <EmployeeDocumentsPanel /> },
          { key: 'leave', label: t('tabs.leave'), content: <LeavePanel /> },
          ...(can('hr.salaries') ? [{ key: 'payroll', label: t('tabs.payroll'), content: <PayrollPanel /> }] : []),
        ]}
      />
    </div>
  )
}
