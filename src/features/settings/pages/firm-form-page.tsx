import { zodResolver } from '@hookform/resolvers/zod'
import { FormProvider, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'
import { FieldGroup, SelectField, TextField } from '@/components/common/fields'
import { FormPage } from '@/components/common/form-page'
import { PageHeader } from '@/components/common/page-header'
import { QueryView } from '@/components/common/states'
import { useUnsavedChanges } from '@/components/common/use-unsaved-changes'
import { RowsSkeleton } from '@/components/common/widget'
import { EMIRATES } from '@/lib/countries'
import { useSubmit } from '@/lib/use-submit'
import { email, phone, requiredText } from '@/lib/validation'
import { FIRM_PARTS, firmValues, scriptOf } from '../firm-fields'
import { useFirm, useSaveFirm } from '../hooks'
import type { FirmSettings } from '../types'

const schema = z.object({
  name_en: requiredText, name_ar: requiredText, address_en: requiredText, address_ar: requiredText, city_en: requiredText, city_ar: requiredText,
  emirate: requiredText, trn: requiredText, licence: requiredText, phone, email,
  bank_name_en: requiredText, bank_name_ar: requiredText, account_name_en: requiredText, account_name_ar: requiredText, iban: requiredText, swift: requiredText,
})

export function FirmFormPage() {
  return <QueryView page query={useFirm()} skeleton={<RowsSkeleton />}>{(firm) => <FirmForm firm={firm} />}</QueryView>
}

function FirmForm({ firm }: { firm: FirmSettings }) {
  const { t } = useTranslation(['settings', 'common'])
  const navigate = useNavigate()
  const save = useSaveFirm()
  const form = useForm({ resolver: zodResolver(schema), defaultValues: firmValues(firm) })
  const { allowLeave, prompt } = useUnsavedChanges(form.formState.isDirty)
  const { error, submit, pending } = useSubmit(form, async (values) => {
    await save.mutateAsync(values)
    allowLeave()
    toast.success(t('firm.saved'))
    void navigate('/settings?tab=firm')
  })
  return (
    <FormProvider {...form}>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
        <PageHeader title={t('firm.editTitle')} description={t('firm.note')} />
        <FormPage submit={t('firm.save')} cancelTo="/settings?tab=firm" pending={pending} error={error} onSubmit={submit}>
          {FIRM_PARTS.map((part) => (
            <FieldGroup key={part.key} title={t(`firm.${part.key}`)} description={part.key === 'bank' ? t('firm.bankHint') : undefined}>
              {part.fields.map((field) => {
                const hint = (firm.placeholders as string[]).includes(field) ? t('firm.standIn') : undefined
                return field === 'emirate'
                  ? <SelectField key={field} name={field} label={t('firm.fields.emirate')} hint={hint} options={EMIRATES.map((value) => ({ value, label: t(`common:emirates.${value}`) }))} />
                  : <TextField key={field} name={field} label={t(`firm.fields.${field}`)} script={scriptOf(field)} hint={hint} />
              })}
            </FieldGroup>
          ))}
        </FormPage>
        {prompt}
      </div>
    </FormProvider>
  )
}
