import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { PageHeader } from '@/components/common/page-header'
import { QueryView } from '@/components/common/states'
import { RowsSkeleton } from '@/components/common/widget'
import { useFormat } from '@/lib/use-format'
import { ClientForm } from '../components/client-form'
import { useClient } from '../hooks'

export function ClientFormPage() {
  const { id } = useParams()
  return id ? <EditClient id={id} /> : <NewClient />
}

function NewClient() {
  const { t } = useTranslation('clients')
  return (
    <div className="grid gap-4 lg:gap-6">
      <PageHeader title={t('new')} description={t('form.newDescription')} />
      <ClientForm />
    </div>
  )
}

function EditClient({ id }: { id: string }) {
  const { t } = useTranslation('clients')
  const format = useFormat()
  return (
    <QueryView page query={useClient(id)} skeleton={<RowsSkeleton />}>
      {(client) => (
        <div className="grid gap-4 lg:gap-6">
          <PageHeader title={t('form.editTitle')} description={format.text(client.name)} />
          <ClientForm key={client.id} client={client} />
        </div>
      )}
    </QueryView>
  )
}
