import { zodResolver } from '@hookform/resolvers/zod'
import { FormProvider, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { ChoiceField, MoneyField, TextAreaField, TextField } from '@/components/common/fields'
import { FileField } from '@/components/common/file-field'
import { FormDialog } from '@/components/common/form-dialog'
import { useSubmit } from '@/lib/use-submit'
import { useAddJudgment } from '../hooks'
import { judgmentSchema } from '../schemas'
import { JUDGMENT_OUTCOMES, type Judgment, type JudgmentInput } from '../types'

const defaultValues: JudgmentInput = { issued_on: '', summary: '', outcome: '', amount_awarded: '', document: null }

export function JudgmentDialog({ caseId, onSaved, onClose }: { caseId: string; onSaved: (judgment: Judgment) => void; onClose: () => void }) {
  const { t } = useTranslation('cases')
  const add = useAddJudgment(caseId)
  const form = useForm({ resolver: zodResolver(judgmentSchema), defaultValues })
  const { error, submit, pending } = useSubmit(form, async (values) => onSaved(await add.mutateAsync(values)))
  return (
    <FormProvider {...form}>
      <FormDialog
        title={t('judgment.record')}
        description={t('judgment.description')}
        submit={t('judgment.save')}
        dirty={form.formState.isDirty}
        pending={pending}
        error={error}
        onSubmit={submit}
        onClose={onClose}
      >
        <TextField name="issued_on" label={t('judgment.date')} type="date" script="code" />
        <TextAreaField name="summary" label={t('judgment.summary')} />
        <ChoiceField
          name="outcome"
          label={t('judgment.outcome')}
          options={JUDGMENT_OUTCOMES.map((value) => ({ value, label: t(`outcome.${value}`) }))}
        />
        <MoneyField name="amount_awarded" label={t('judgment.amount')} optional />
        <FileField name="document" label={t('judgment.document')} optional />
      </FormDialog>
    </FormProvider>
  )
}
