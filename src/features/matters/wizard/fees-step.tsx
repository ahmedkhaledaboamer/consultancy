import { zodResolver } from '@hookform/resolvers/zod'
import { PlusIcon, Trash2Icon } from 'lucide-react'
import { FormProvider, useFieldArray, useForm, useFormContext, useWatch, type Resolver } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { ChoiceField, FieldGroup, MoneyField, TextField } from '@/components/common/fields'
import { Button } from '@/components/ui/button'
import { useFormat } from '@/lib/use-format'
import { EMPTY_MILESTONE, feeDefaults, feeSchema, type FeeValues } from '../schemas'
import { FEE_TYPES, type FeeInput } from '../types'
import { StepFrame } from './step-frame'
import type { StepProps } from './steps'
import { useStepForm } from './use-step-form'

export function FeesStep({ matter, onBack, ...actions }: StepProps) {
  const { t } = useTranslation('matters')
  const format = useFormat()
  const form = useForm<FeeValues, unknown, FeeInput>({
    // The schema checks one kind of fee at a time, while the form holds the fields of all four.
    resolver: zodResolver(feeSchema) as unknown as Resolver<FeeValues, unknown, FeeInput>,
    defaultValues: feeDefaults(matter.fee, format.language),
  })
  const type = useWatch({ control: form.control, name: 'type' })
  const { prompt, ...step } = useStepForm({ matter, form, toInput: (fee) => ({ fee }), ...actions })
  return (
    <FormProvider {...form}>
      <StepFrame {...step} isDraft={matter.status === 'draft'} onBack={onBack}>
        <ChoiceField
          name="type"
          label={t('fee.type')}
          options={FEE_TYPES.map((value) => ({ value, label: t(`fee.types.${value}`), hint: t(`fee.hints.${value}`) }))}
        />
        {type === 'milestone' && <Milestones />}
        {type && type !== 'milestone' && (
          <FieldGroup key={type} title={t(`fee.types.${type}`)} description={t('fee.vatNote')}>
            {type === 'hourly' && (
              <>
                <MoneyField name="hourly_rate" label={t('fee.hourly_rate')} />
                <MoneyField name="cap" label={t('fee.cap')} optional />
              </>
            )}
            {type === 'fixed' && <MoneyField name="amount" label={t('fee.amount')} />}
            {type === 'retainer' && (
              <>
                <MoneyField name="monthly_amount" label={t('fee.monthly_amount')} />
                <TextField name="hours_included" label={t('fee.hours_included')} script="code" inputMode="numeric" />
              </>
            )}
          </FieldGroup>
        )}
      </StepFrame>
      {prompt}
    </FormProvider>
  )
}

function Milestones() {
  const { t } = useTranslation('matters')
  const { control } = useFormContext<FeeValues>()
  const { fields, append, remove } = useFieldArray({ control, name: 'milestones' })
  return (
    <fieldset className="grid gap-4 rounded-lg border bg-card p-4">
      <legend className="contents">
        <span className="font-semibold">{t('fee.types.milestone')}</span>
      </legend>
      <p className="-mt-3 text-sm text-muted-foreground">{t('fee.milestonesHint')}</p>
      <ol className="grid gap-4">
        {fields.map((field, index) => (
          <li key={field.id} className="grid items-start gap-3 max-sm:border-b max-sm:pb-4 sm:grid-cols-[1fr_12rem_auto]">
            <TextField name={`milestones.${index}.title`} label={t('fee.milestoneTitle', { number: index + 1 })} />
            <MoneyField name={`milestones.${index}.amount`} label={t('fee.milestoneAmount')} />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="sm:mt-5"
              aria-label={t('fee.removeMilestone', { number: index + 1 })}
              disabled={fields.length === 1}
              onClick={() => remove(index)}
            >
              <Trash2Icon />
            </Button>
          </li>
        ))}
      </ol>
      <Button type="button" variant="outline" className="justify-self-start" onClick={() => append(EMPTY_MILESTONE)}>
        <PlusIcon />
        {t('fee.addMilestone')}
      </Button>
    </fieldset>
  )
}
