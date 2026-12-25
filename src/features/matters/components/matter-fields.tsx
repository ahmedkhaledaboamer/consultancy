import { useFormContext, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { SelectField } from '@/components/common/fields'
import { useClients } from '@/features/clients/hooks'
import { useFormat } from '@/lib/use-format'
import { useMatters } from '../hooks'

// The API sends at most 100 rows a page, which is more than the clients and matters of the firm today.
const ALL = { per_page: 100 }

function useMatterOptions(client: string, openOnly: boolean) {
  const format = useFormat()
  const matters = useMatters({ ...ALL, client: client || undefined })
  // While another client loads, the list still holds the matters of the one before.
  if (matters.isPlaceholderData) return []
  return (matters.data?.data ?? [])
    .filter((matter) => !openOnly || matter.status !== 'closed')
    .map(({ id, title }) => ({ value: id, label: `${format.text(title)} (${id})` }))
}

/** Chooses one of the matters the user may see. */
export function MatterField({ name = 'matter_id', openOnly = false, hint, onChange }: { name?: string; openOnly?: boolean; hint?: string; onChange?: () => void }) {
  const { t } = useTranslation()
  return <SelectField name={name} label={t('form.matter')} hint={hint} onChange={onChange} options={useMatterOptions('', openOnly)} />
}

/** A client and then one of that client's matters. */
export function ClientMatterFields({
  matterOptional = false,
  openOnly = false,
  onMatterChange,
}: {
  matterOptional?: boolean
  openOnly?: boolean
  onMatterChange?: () => void
}) {
  const { t } = useTranslation()
  const format = useFormat()
  const { control, setValue } = useFormContext<{ client_id: string; matter_id: string }>()
  const client = useWatch({ control, name: 'client_id' })
  const clients = useClients({ ...ALL, sort: 'name' })
  const matters = useMatterOptions(client, openOnly)
  return (
    <>
      <SelectField
        name="client_id"
        label={t('form.client')}
        options={(clients.data?.data ?? []).map(({ id, name }) => ({ value: id, label: format.text(name) }))}
        onChange={() => {
          setValue('matter_id', '')
          onMatterChange?.()
        }}
      />
      <SelectField name="matter_id" label={t('form.matter')} optional={matterOptional} onChange={onMatterChange} disabled={!client} options={client ? matters : []} />
    </>
  )
}
