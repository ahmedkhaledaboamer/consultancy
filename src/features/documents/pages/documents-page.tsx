import { useTranslation } from 'react-i18next'
import { PageHeader } from '@/components/common/page-header'
import { DocumentsPanel } from '../components/documents-panel'

export function DocumentsPage() {
  const { t } = useTranslation('documents')
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <PageHeader title={t('title')} description={t('description')} />
      <DocumentsPanel />
    </div>
  )
}
