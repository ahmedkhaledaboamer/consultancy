import { zodResolver } from '@hookform/resolvers/zod'
import { FormProvider, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { CheckboxGroup } from '@/components/common/checkbox-group'
import { FieldGroup, SelectField, TextField } from '@/components/common/fields'
import { FormPage } from '@/components/common/form-page'
import { PageHeader } from '@/components/common/page-header'
import { QueryView } from '@/components/common/states'
import { useUnsavedChanges } from '@/components/common/use-unsaved-changes'
import { RowsSkeleton } from '@/components/common/widget'
import { useCourtOptions } from '@/features/cases/hooks'
import type { CourtOptions } from '@/features/cases/types'
import { useFormat } from '@/lib/use-format'
import { useSubmit } from '@/lib/use-submit'
import { useAdvocate, useSaveAdvocate } from '../hooks'
import { advocateDefaults, advocateSchema } from '../schemas'
import { LANGUAGES, type Advocate } from '../types'

export function AdvocateFormPage() {
  const { id } = useParams()
  const { t } = useTranslation('advocates')
  return id ? <EditAdvocate id={id} /> : (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <PageHeader title={t('new')} description={t('form.newDescription')} />
      <WithOptions />
    </div>
  )
}

function EditAdvocate({ id }: { id: string }) {
  const { t } = useTranslation('advocates')
  const format = useFormat()
  return (
    <QueryView page query={useAdvocate(id)} skeleton={<RowsSkeleton />}>
      {(advocate) => (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
          <PageHeader title={t('edit')} description={format.text(advocate.name)} />
          <WithOptions key={advocate.id} advocate={advocate} />
        </div>
      )}
    </QueryView>
  )
}

/** The lists come first, because a browser can only select a value it can find. */
const WithOptions = ({ advocate }: { advocate?: Advocate }) => (
  <QueryView query={useCourtOptions()} skeleton={<RowsSkeleton />}>
    {(options) => <AdvocateForm advocate={advocate} options={options} />}
  </QueryView>
)

function AdvocateForm({ advocate, options }: { advocate?: Advocate; options: CourtOptions }) {
  const { t } = useTranslation('advocates')
  const format = useFormat()
  const navigate = useNavigate()
  const save = useSaveAdvocate(advocate?.id)
  const form = useForm({ resolver: zodResolver(advocateSchema), defaultValues: advocateDefaults(advocate, format.language) })
  const { allowLeave, prompt } = useUnsavedChanges(form.formState.isDirty)
  const { error, submit, pending } = useSubmit(form, async (values) => {
    const saved = await save.mutateAsync(values)
    allowLeave()
    toast.success(t(advocate ? 'form.updated' : 'form.created'))
    void navigate(`/advocates/${saved.id}`)
  })
  return (
    <FormProvider {...form}>
      <FormPage
        submit={t(advocate ? 'form.save' : 'form.create')}
        cancelTo={advocate ? `/advocates/${advocate.id}` : '/advocates'}
        pending={pending}
        error={error}
        onSubmit={submit}
      >
        <FieldGroup title={t('form.identity')}>
          <TextField name="name_en" label={t('fields.name_en')} script="english" />
          <TextField name="name_ar" label={t('fields.name_ar')} script="arabic" />
          <TextField name="firm_en" label={t('fields.firm_en')} script="english" />
          <TextField name="firm_ar" label={t('fields.firm_ar')} script="arabic" />
        </FieldGroup>
        <FieldGroup title={t('form.licence')}>
          <TextField name="licence_number" label={t('fields.number')} script="code" />
          <SelectField
            name="authority_id"
            label={t('fields.authority')}
            options={options.licence_authorities.map(({ id, name }) => ({ value: id, label: format.text(name) }))}
          />
          <TextField name="licence_expires_on" label={t('fields.expires')} type="date" script="code" />
        </FieldGroup>
        <FieldGroup title={t('form.practice')}>
          <CheckboxGroup
            name="court_ids"
            label={t('fields.courts')}
            options={options.courts.map(({ id, name }) => ({ value: id, label: format.text(name) }))}
          />
          <CheckboxGroup
            name="languages"
            label={t('fields.languages')}
            options={LANGUAGES.map((value) => ({ value, label: t(`language.${value}`) }))}
          />
        </FieldGroup>
        <FieldGroup title={t('form.contact')}>
          <TextField name="phone" label={t('fields.phone')} type="tel" script="code" />
          <TextField name="email" label={t('fields.email')} type="email" script="code" />
          <TextField name="address" label={t('fields.address')} className="sm:col-span-2" />
        </FieldGroup>
      </FormPage>
      {prompt}
    </FormProvider>
  )
}
