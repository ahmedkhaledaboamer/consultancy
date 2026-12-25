import { zodResolver } from '@hookform/resolvers/zod'
import { FormProvider, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { ChoiceField, FieldGroup, MoneyField, SelectField, TextAreaField, TextField } from '@/components/common/fields'
import { useFormat } from '@/lib/use-format'
import { fieldOptions, TYPE_FIELDS, type FieldConfig, type OptionField } from '../fields'
import { detailsDefaults, detailsInput, detailsSchema } from '../schemas'
import { MATTER_TYPES } from '../types'
import { StepFrame } from './step-frame'
import type { StepProps } from './steps'
import { useStepForm } from './use-step-form'

export function DetailsStep({ matter, onBack, ...actions }: StepProps) {
  const { t } = useTranslation('matters')
  const format = useFormat()
  const form = useForm({ resolver: zodResolver(detailsSchema), defaultValues: detailsDefaults(matter, format.language) })
  const type = useWatch({ control: form.control, name: 'type' })
  const { prompt, ...step } = useStepForm({ matter, form, toInput: detailsInput, allowGaps: true, ...actions })
  return (
    <FormProvider {...form}>
      <StepFrame {...step} isDraft={matter.status === 'draft'} onBack={onBack}>
        <ChoiceField name="type" label={t('list.type')} options={MATTER_TYPES.map((value) => ({ value, label: t(`type.${value}`) }))} />
        <FieldGroup title={t('wizard.about')} description={t('wizard.titleHint')}>
          <TextField name="title_en" label={t('fields.title_en')} script="english" />
          <TextField name="title_ar" label={t('fields.title_ar')} script="arabic" />
          <div className="sm:col-span-2">
            <TextAreaField name="description" label={t('fields.description')} optional />
          </div>
        </FieldGroup>
        {type && (
          <FieldGroup key={type} title={t(`type.${type}`)}>
            {TYPE_FIELDS[type].map((field) => <TypeField key={field.name} field={field} />)}
          </FieldGroup>
        )}
      </StepFrame>
      {prompt}
    </FormProvider>
  )
}

function TypeField({ field: { name, kind, required } }: { field: FieldConfig }) {
  const { t } = useTranslation('matters')
  const props = { name: `details.${name}`, label: t(`fields.${name}`), optional: !required }
  switch (kind) {
    case 'option': {
      const values: readonly string[] = fieldOptions(name as OptionField)
      return <SelectField {...props} options={values.map((value) => ({ value, label: t(`options.${name as OptionField}.${value}` as never) }))} />
    }
    case 'money':
      return <MoneyField {...props} />
    case 'date':
      return <TextField {...props} type="date" script="code" />
    case 'reference':
      return <TextField {...props} script="code" />
    default:
      return <TextField {...props} />
  }
}
