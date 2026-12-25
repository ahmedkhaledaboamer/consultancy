import { zodResolver } from '@hookform/resolvers/zod'
import { PlusIcon, Trash2Icon } from 'lucide-react'
import { FormProvider, useFieldArray, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { ChoiceField, MoneyField, SelectField, TextField } from '@/components/common/fields'
import { FileField } from '@/components/common/file-field'
import { FormDialog } from '@/components/common/form-dialog'
import { Button } from '@/components/ui/button'
import { useCaseChoices } from '@/features/cases/components/use-case-choices'
import { CASE_LEVELS, type CaseListItem } from '@/features/cases/types'
import { todayInDubai } from '@/lib/dubai-time'
import { useFieldError } from '@/lib/use-form-errors'
import { useSubmit } from '@/lib/use-submit'
import { useAddAgreement } from '../hooks'
import { agreementSchema } from '../schemas'
import { FEE_BASES, type AgreementInput } from '../types'

const EMPTY_STAGE = { level: '', amount: '' }

export function AgreementDialog({ advocateId, cases, onClose }: { advocateId: string; cases: CaseListItem[]; onClose: () => void }) {
  const { t } = useTranslation(['advocates', 'cases'])
  const choices = useCaseChoices()
  const fieldError = useFieldError()
  const add = useAddAgreement(advocateId)
  const defaultValues: AgreementInput = {
    case_id: '', basis: 'fixed', rate: '', stages: [EMPTY_STAGE], signed_on: todayInDubai(), document: null,
  }
  const form = useForm({ resolver: zodResolver(agreementSchema), defaultValues })
  const basis = useWatch({ control: form.control, name: 'basis' })
  const stages = useFieldArray({ control: form.control, name: 'stages' })
  const { error, submit, pending } = useSubmit(form, async (values) => {
    await add.mutateAsync(values)
    toast.success(t('agreement.saved'))
    onClose()
  })
  // The API answers about the list of stages as a whole.
  const { stages: stagesError } = form.formState.errors
  const listError = fieldError(stagesError?.message ? { type: stagesError.type ?? '', message: stagesError.message } : stagesError?.root)
  return (
    <FormProvider {...form}>
      <FormDialog
        title={t('agreement.add')}
        submit={t('agreement.save')}
        dirty={form.formState.isDirty}
        pending={pending}
        error={error}
        onSubmit={submit}
        onClose={onClose}
      >
        <SelectField
          name="case_id"
          label={t('agreement.case')}
          hint={t('agreement.caseHint')}
          options={choices(cases)}
        />
        <ChoiceField
          name="basis"
          label={t('agreement.basis')}
          options={FEE_BASES.map((value) => ({ value, label: t(`basis.${value}`) }))}
        />
        {basis === 'per_stage' ? (
          <fieldset className="grid gap-3">
            <legend className="mb-2 text-sm font-medium">{t('agreement.stages')}</legend>
            {stages.fields.map((row, i) => (
              <div key={row.id} className="grid grid-cols-[1fr_1fr_auto] items-start gap-2">
                <SelectField
                  name={`stages.${i}.level`}
                  label={t('agreement.stage', { number: i + 1 })}
                  options={CASE_LEVELS.map((value) => ({ value, label: t(`cases:level.${value}`) }))}
                />
                <MoneyField name={`stages.${i}.amount`} label={t('agreement.stageAmount')} />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="mt-5"
                  aria-label={t('agreement.removeStage', { number: i + 1 })}
                  disabled={stages.fields.length === 1}
                  onClick={() => stages.remove(i)}
                >
                  <Trash2Icon />
                </Button>
              </div>
            ))}
            {listError && <p role="alert" className="text-sm text-destructive">{listError}</p>}
            <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => stages.append(EMPTY_STAGE)}>
              <PlusIcon />
              {t('agreement.addStage')}
            </Button>
          </fieldset>
        ) : (
          <MoneyField name="rate" label={t(basis === 'per_hearing' ? 'agreement.perHearing' : 'agreement.amount')} />
        )}
        <TextField name="signed_on" label={t('agreement.signedOn')} type="date" script="code" />
        <FileField name="document" label={t('agreement.document')} optional />
      </FormDialog>
    </FormProvider>
  )
}
