import { useFormContext, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { CheckboxField, MoneyField, SelectField, TextField } from '@/components/common/fields'
import { useFormat } from '@/lib/use-format'
import { useFolders } from '../hooks'
import { DOCUMENT_CATEGORIES } from '../types'

interface Values {
  client_id: string
  matter_id: string
  category: string
  has_contract: boolean
}

/** Everything about a document except its title, client, matter and file. */
export function DocumentFields({ withContract = true }: { withContract?: boolean }) {
  const { t } = useTranslation('documents')
  const format = useFormat()
  const { control } = useFormContext<Values>()
  const [client, matter, category, hasContract] = useWatch({ control, name: ['client_id', 'matter_id', 'category', 'has_contract'] })
  const place = useFolders({ client: client || undefined, matter: matter || undefined })
  const folders = client ? (place.data?.folders ?? []).filter((folder) => folder.kind === 'folder') : []
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          name="category"
          label={t('fields.category')}
          options={DOCUMENT_CATEGORIES.map((value) => ({ value, label: t(`category.${value}`) }))}
        />
        {folders.length > 0 && (
          <SelectField
            name="folder_id"
            label={t('fields.folder')}
            optional
            options={folders.map(({ id, name }) => ({ value: id, label: format.text(name) }))}
          />
        )}
      </div>
      <CheckboxField name="confidential" label={t('confidentialField')} hint={t('confidentialHint')} />
      {category === 'contract' && withContract && (
        <fieldset className="grid gap-4 rounded-lg border p-3">
          <legend className="contents">
            <CheckboxField name="has_contract" label={t('contract.title')} />
          </legend>
          {hasContract && (
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField name="contract.parties" label={t('contract.parties')} className="sm:col-span-2" />
              <TextField name="contract.starts_on" label={t('contract.starts')} type="date" script="code" />
              <TextField name="contract.ends_on" label={t('contract.ends')} type="date" script="code" optional />
              <TextField name="contract.renewal_notice_days" label={t('contract.notice')} hint={t('contract.noticeHint')} script="code" inputMode="numeric" optional />
              <MoneyField name="contract.value" label={t('contract.value')} optional />
            </div>
          )}
        </fieldset>
      )}
    </>
  )
}
