import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { ActivityList } from '@/components/common/activity-list'
import { QueryView } from '@/components/common/states'
import { UrlTabs, type TabItem } from '@/components/common/url-tabs'
import { RowsSkeleton, Widget } from '@/components/common/widget'
import { useCan } from '@/features/auth/hooks'
import { InvoicesPanel } from '@/features/billing/components/invoices-panel'
import { DocumentsPanel } from '@/features/documents/components/documents-panel'
import { ClientMatters } from '@/features/matters/components/client-matters'
import { ClientHeader } from '../components/client-header'
import { ContactsTab } from '../components/contacts-tab'
import { DetailsTab } from '../components/details-tab'
import { DocumentRows, KycTab } from '../components/kyc-tab'
import { useClient, useClientActivity } from '../hooks'
import type { Client } from '../types'

export function ClientPage() {
  const id = useParams().id!
  return (
    <QueryView page query={useClient(id)} skeleton={<RowsSkeleton />}>
      {(client) => <Profile key={client.id} client={client} />}
    </QueryView>
  )
}

function Profile({ client }: { client: Client }) {
  const { t } = useTranslation('clients')
  const can = useCan()
  const tabs: TabItem[] = [
    { key: 'details', label: t('tabs.details'), content: <DetailsTab client={client} /> },
    { key: 'contacts', label: t('tabs.contacts'), content: <ContactsTab client={client} /> },
    { key: 'kyc', label: t('tabs.kyc'), content: <KycTab client={client} /> },
    ...(can('matters.view') ? [{ key: 'matters', label: t('tabs.matters'), content: <ClientMatters clientId={client.id} /> }] : []),
    ...(can('documents.view') ? [{ key: 'documents', label: t('tabs.documents'), content: <DocumentsTab client={client} /> }] : []),
    ...(can('billing.view') ? [{ key: 'invoices', label: t('tabs.invoices'), content: <InvoicesPanel clientId={client.id} /> }] : []),
    { key: 'activity', label: t('tabs.activity'), content: <ClientActivity id={client.id} /> },
  ]
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <ClientHeader client={client} />
      <UrlTabs label={t('tabs.label')} tabs={tabs} />
    </div>
  )
}

const ClientActivity = ({ id }: { id: string }) => <ActivityList query={useClientActivity(id)} />

function DocumentsTab({ client }: { client: Client }) {
  const { t } = useTranslation('documents')
  const received = client.kyc.documents.some((document) => document.received_on)
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <DocumentsPanel root={{ client: client.id }} />
      {received && (
        <Widget title={t('client.kycTitle')} description={t('client.kycDescription')}>
          <DocumentRows kyc={client.kyc} receivedOnly />
        </Widget>
      )}
    </div>
  )
}
