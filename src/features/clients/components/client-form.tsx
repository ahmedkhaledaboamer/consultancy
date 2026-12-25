import { zodResolver } from '@hookform/resolvers/zod'
import { PlusIcon, Trash2Icon, TriangleAlertIcon } from 'lucide-react'
import { useState } from 'react'
import { FormProvider, useFieldArray, useForm, useFormContext, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/common/confirm-dialog'
import { CheckboxField, ChoiceField, FieldGroup, SelectField, TextField } from '@/components/common/fields'
import { Spinner } from '@/components/common/spinner'
import { useUnsavedChanges } from '@/components/common/use-unsaved-changes'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { COUNTRIES, EMIRATES } from '@/lib/countries'
import { applyServerErrors } from '@/lib/form-errors'
import { useDebounced } from '@/lib/use-debounced'
import { useApiErrorMessage, useFieldError } from '@/lib/use-form-errors'
import { useFormat } from '@/lib/use-format'
import { useConsultants, useDuplicates, useFindDuplicates, useSaveClient } from '../hooks'
import { clientDefaults, clientSchema, EMPTY_OWNER, shownFields, type ClientFormValues } from '../schemas'
import {
  CLIENT_SOURCES, CLIENT_TYPES, ID_TYPES, LICENCE_AUTHORITIES, type Client, type ClientInput, type DuplicateClient,
} from '../types'
import { DuplicateList } from './duplicate-warning'

export function ClientForm({ client }: { client?: Client }) {
  const { t } = useTranslation(['clients', 'common'])
  const format = useFormat()
  const navigate = useNavigate()
  const errorMessage = useApiErrorMessage()
  const save = useSaveClient(client?.id)
  const findDuplicates = useFindDuplicates()
  const consultants = useConsultants()
  const [formError, setFormError] = useState<string>()
  const [duplicates, setDuplicates] = useState<{ clients: DuplicateClient[]; input: ClientInput }>()

  const form = useForm<ClientFormValues, unknown, ClientInput>({
    resolver: zodResolver(clientSchema),
    defaultValues: clientDefaults(client, format.language),
  })
  const [type, country, in_business] = useWatch({ control: form.control, name: ['type', 'country', 'in_business'] })
  const shown = shownFields({ type, country, in_business })
  const { allowLeave, prompt } = useUnsavedChanges(form.formState.isDirty)

  const store = async (input: ClientInput) => {
    setDuplicates(undefined)
    try {
      const saved = await save.mutateAsync(input)
      allowLeave()
      toast.success(t(client ? 'form.updated' : 'form.created'))
      if (client?.kyc_status === 'approved' && saved.kyc_status === 'pending') toast.warning(t('form.kycReset'))
      void navigate(`/clients/${saved.id}`)
    } catch (error) {
      setFormError(applyServerErrors(form, error) ? t('common:states.fixErrors') : errorMessage(error))
    }
  }

  const submit = form.handleSubmit(
    async (input) => {
      setFormError(undefined)
      const { dirtyFields } = form.formState
      const identityChanged =
        !client || dirtyFields.name_en || dirtyFields.name_ar || dirtyFields.id_number || dirtyFields.licence_number
      if (identityChanged) {
        const found = await findDuplicates({
          name_en: input.name_en,
          name_ar: input.name_ar,
          identifier: input.id_number ?? input.licence_number ?? '',
          except: client?.id,
        }).catch(() => []) // The check only warns, so a failure must not stop the user from saving.
        if (found.length > 0) {
          setDuplicates({ clients: found, input })
          return
        }
      }
      await store(input)
    },
    () => setFormError(t('common:states.fixErrors')),
  )

  return (
    <FormProvider {...form}>
      <form noValidate className="grid max-w-4xl gap-4" onSubmit={(event) => void submit(event)}>
        {formError && (
          <Alert variant="destructive">
            <AlertDescription>{formError}</AlertDescription>
          </Alert>
        )}
        {client?.kyc_status === 'approved' && (
          <Alert role="note">
            <AlertDescription>{t('form.kycNotice')}</AlertDescription>
          </Alert>
        )}
        {!client && (
          <ChoiceField
            name="type"
            label={t('list.type')}
            options={CLIENT_TYPES.map((value) => ({ value, label: t(`type.${value}`) }))}
          />
        )}

        <div>
          <FieldGroup title={t(type === 'company' ? 'form.companyDetails' : 'form.personalDetails')}>
            <TextField name="name_en" label={t('form.nameEn')} script="english" />
            <TextField name="name_ar" label={t('form.nameAr')} script="arabic" />
            {type === 'individual' ? (
              <>
                <CountryField name="nationality" label={t('form.nationality')} />
                <SelectField
                  name="id_type"
                  label={t('form.idType')}
                  options={ID_TYPES.map((value) => ({ value, label: t(`idType.${value}`) }))}
                />
                <TextField name="id_number" label={t('form.idNumber')} script="code" />
                <TextField name="id_expires_on" label={t('form.idExpiry')} type="date" script="code" />
              </>
            ) : (
              <>
                <TextField name="licence_number" label={t('form.licenceNumber')} script="code" />
                <SelectField
                  name="licence_authority"
                  label={t('form.licenceAuthority')}
                  options={LICENCE_AUTHORITIES.map((value) => ({ value, label: t(`authority.${value}`) }))}
                />
                <TextField name="licence_expires_on" label={t('form.licenceExpiry')} type="date" script="code" />
              </>
            )}
          </FieldGroup>
          <LiveDuplicateWarning client={client} />
        </div>

        {type === 'company' && (
          <>
            <FieldGroup title={t('form.signatory')} description={t('form.oneLanguage')}>
              <TextField name="signatory_en" label={t('form.signatoryEn')} script="english" />
              <TextField name="signatory_ar" label={t('form.signatoryAr')} script="arabic" />
            </FieldGroup>
            <OwnersFields />
          </>
        )}

        <FieldGroup title={t('form.contactDetails')}>
          <TextField name="phone" label={t('form.phone')} type="tel" script="code" />
          <TextField name="email" label={t('form.email')} type="email" script="code" />
          <SelectField
            name="preferred_language"
            label={t('form.preferredLanguage')}
            options={(['ar', 'en'] as const).map((value) => ({ value, label: t(`language.${value}`) }))}
          />
          <SelectField
            name="source"
            label={t('form.source')}
            options={CLIENT_SOURCES.map((value) => ({ value, label: t(`source.${value}`) }))}
          />
          <SelectField
            // The options arrive after the form, and the browser only selects a value it can find.
            key={consultants.isSuccess ? 'ready' : 'loading'}
            name="consultant_id"
            label={t('list.consultant')}
            options={(consultants.data ?? []).map(({ id, name }) => ({ value: id, label: format.text(name) }))}
          />
        </FieldGroup>

        <FieldGroup title={t('form.address')}>
          <TextField name="address" label={t('form.address')} hint={t('form.addressHint')} className="sm:col-span-2" />
          <CountryField name="country" label={t('form.country')} />
          <TextField name="city" label={t('form.city')} />
          {shown.emirate && <SelectField name="emirate" label={t('form.emirate')} options={EMIRATES.map((value) => ({ value, label: t(`common:emirates.${value}`) }))} />}
          {shown.region && <TextField name="region" label={t('form.region')} hint={t('form.regionHint')} optional />}
        </FieldGroup>

        <FieldGroup title={t('form.tax')} description={t('form.taxHint')}>
          {type === 'individual' && (
            <div className="sm:col-span-2"><CheckboxField name="in_business" label={t('form.inBusiness')} hint={t('form.inBusinessHint')} /></div>
          )}
          {shown.trn && <TextField name="trn" label={t('form.trn')} script="code" inputMode="numeric" optional />}
          {shown.participant_id && <TextField name="participant_id" label={t('form.participant')} hint={t('form.participantHint')} script="code" inputMode="numeric" optional />}
        </FieldGroup>

        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => void navigate(client ? `/clients/${client.id}` : '/clients')}>
            {t('common:actions.cancel')}
          </Button>
          <Button type="submit" disabled={form.formState.isSubmitting || save.isPending}>
            {(form.formState.isSubmitting || save.isPending) && <Spinner />}
            {t(client ? 'form.save' : 'form.create')}
          </Button>
        </div>
      </form>
      <ConfirmDialog
        open={duplicates !== undefined}
        title={t('duplicates.title')}
        description={t('duplicates.confirm')}
        confirm={t('duplicates.saveAnyway')}
        cancel={t('duplicates.review')}
        onCancel={() => setDuplicates(undefined)}
        onConfirm={() => duplicates && void store(duplicates.input)}
      >
        {duplicates && <DuplicateList clients={duplicates.clients} />}
      </ConfirmDialog>
      {prompt}
    </FormProvider>
  )
}

function CountryField({ name, label }: { name: string; label: string }) {
  const format = useFormat()
  const options = COUNTRIES.map((value) => ({ value, label: format.country(value) })).sort((a, b) =>
    a.label.localeCompare(b.label, format.language),
  )
  return <SelectField name={name} label={label} options={options} />
}

function LiveDuplicateWarning({ client }: { client?: Client }) {
  const { t } = useTranslation('clients')
  const { control } = useFormContext<ClientFormValues>()
  const [type, name_en, name_ar, id_number, licence_number] = useWatch({
    control,
    name: ['type', 'name_en', 'name_ar', 'id_number', 'licence_number'],
  })
  const identifier = type === 'company' ? licence_number : id_number
  // One string, so an unchanged form does not start the timer again.
  const typed = useDebounced(JSON.stringify([name_en.trim(), name_ar.trim(), identifier.trim()]), 400)
  const [en = '', ar = '', number = ''] = JSON.parse(typed) as string[]
  const query = useDuplicates({ name_en: en, name_ar: ar, identifier: number, except: client?.id })
  const found = en || ar || number ? (query.data ?? []) : []
  return (
    <div role="status">
      {found.length > 0 && (
        <div className="mt-4 flex gap-2.5 rounded-lg border border-warning/40 bg-warning-soft p-3 text-warning">
          <TriangleAlertIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
          <div className="grid gap-1.5">
            <p className="text-sm font-medium">{t('duplicates.title')}</p>
            <DuplicateList clients={found} />
          </div>
        </div>
      )}
    </div>
  )
}

function OwnersFields() {
  const { t } = useTranslation(['clients', 'common'])
  const { control, formState } = useFormContext<ClientFormValues>()
  const fieldError = useFieldError()
  const { fields, append, remove } = useFieldArray({ control, name: 'owners' })
  const { owners } = formState.errors
  const error = fieldError(owners?.root ?? (owners?.message ? { type: owners.type ?? '', message: owners.message } : undefined))
  return (
    <fieldset className="grid gap-4 rounded-lg border bg-card p-4">
      <legend className="contents">
        <span className="font-semibold">{t('form.owners')}</span>
      </legend>
      <p className="-mt-3 text-sm text-muted-foreground">{t('form.ownersHint')}</p>
      {error && (
        <Alert variant="destructive">
          <AlertTitle>{error}</AlertTitle>
        </Alert>
      )}
      <ul className="grid gap-4">
        {fields.map((field, index) => (
          <li key={field.id} className="grid items-start gap-3 max-sm:border-b max-sm:pb-4 sm:grid-cols-[1fr_1fr_8rem_auto]">
            <TextField name={`owners.${index}.name_en`} label={t('form.ownerEn')} script="english" />
            <TextField name={`owners.${index}.name_ar`} label={t('form.ownerAr')} script="arabic" />
            <TextField name={`owners.${index}.percent`} label={t('form.percent')} script="code" inputMode="decimal" suffix="%" />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="sm:mt-5"
              aria-label={t('form.removeOwner', { number: index + 1 })}
              disabled={fields.length === 1}
              onClick={() => remove(index)}
            >
              <Trash2Icon />
            </Button>
          </li>
        ))}
      </ul>
      <Button type="button" variant="outline" className="justify-self-start" onClick={() => append(EMPTY_OWNER)}>
        <PlusIcon />
        {t('form.addOwner')}
      </Button>
    </fieldset>
  )
}
