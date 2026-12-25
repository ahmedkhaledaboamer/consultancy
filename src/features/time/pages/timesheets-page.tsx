import { useTranslation } from 'react-i18next'
import { PageHeader } from '@/components/common/page-header'
import { UrlTabs } from '@/components/common/url-tabs'
import { useCan } from '@/features/auth/hooks'
import { ApprovalsTab } from '../components/approvals-tab'
import { EntriesPanel } from '../components/entries-panel'
import { WeekTab } from '../components/week-tab'

export function TimesheetsPage() {
  const { t } = useTranslation('time')
  const can = useCan()
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <PageHeader title={t('title')} description={t('description')} />
      <UrlTabs
        lists
        label={t('tabs.label')}
        tabs={[
          ...(can('time.record') ? [{ key: 'week', label: t('tabs.week'), content: <WeekTab /> }] : []),
          { key: 'entries', label: t('tabs.entries'), content: <EntriesPanel /> },
          ...(can('time.approve') ? [{ key: 'approvals', label: t('tabs.approvals'), content: <ApprovalsTab /> }] : []),
        ]}
      />
    </div>
  )
}
