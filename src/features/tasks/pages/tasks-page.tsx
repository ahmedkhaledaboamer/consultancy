import { useTranslation } from 'react-i18next'
import { PageHeader } from '@/components/common/page-header'
import { TasksPanel } from '../components/tasks-panel'

export function TasksPage() {
  const { t } = useTranslation('tasks')
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <PageHeader title={t('title')} description={t('description')} />
      <TasksPanel />
    </div>
  )
}
