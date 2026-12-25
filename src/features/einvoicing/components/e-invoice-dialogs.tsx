import { zodResolver } from '@hookform/resolvers/zod'
import { FormProvider, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { ChoiceField, TextAreaField, TextField } from '@/components/common/fields'
import { FormDialog } from '@/components/common/form-dialog'
import { dubaiToday } from '@/lib/today'
import { useFormSubmit } from '@/lib/use-form-submit'
import { useFormat } from '@/lib/use-format'
import { message, requiredDate, requiredText, text } from '@/lib/validation'
import { useRecordAnswer, useRecordSent } from '../hooks'
import type { EInvoice } from '../types'

const sentSchema = z.object({ sent_on: requiredDate, reference: requiredText })

export function SentDialog({ paper, onClose }: { paper: EInvoice; onClose: () => void }) {
  const { t } = useTranslation('einvoicing')
  const record = useRecordSent(paper.id)
  const form = useForm({ resolver: zodResolver(sentSchema), defaultValues: { sent_on: dubaiToday(), reference: '' } })
  const dialog = useFormSubmit(form, async (values) => {
    await record.mutateAsync(values)
    toast.success(t('sendDialog.done'))
  }, onClose)
  return (
    <FormProvider {...form}>
      <FormDialog title={t('sendDialog.title', { number: `\u2066${paper.id}\u2069` })} description={t('sendDialog.text')} submit={t('actions.send')} {...dialog} onClose={onClose}>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField name="sent_on" label={t('sendDialog.date')} type="date" script="code" />
          <TextField name="reference" label={t('fields.reference')} hint={t('sendDialog.referenceHint')} script="code" />
        </div>
      </FormDialog>
    </FormProvider>
  )
}

const answerSchema = z
  .object({ outcome: requiredText, answered_on: requiredDate, reason: text })
  .refine((v) => v.outcome !== 'rejected' || v.reason.length >= 10, { path: ['reason'], error: message('reason'), when: () => true })

/** Opens with the last answer, so one that was recorded by mistake can be put right. */
export function AnswerDialog({ paper, onClose }: { paper: EInvoice; onClose: () => void }) {
  const { t } = useTranslation('einvoicing')
  const format = useFormat()
  const record = useRecordAnswer(paper.id)
  const last = paper.attempts[0]?.answer
  const form = useForm({
    resolver: zodResolver(answerSchema),
    defaultValues: { outcome: last?.outcome ?? '', answered_on: last?.answered_on ?? dubaiToday(), reason: last?.reason ? format.text(last.reason) : '' },
  })
  const outcome = useWatch({ control: form.control, name: 'outcome' })
  const dialog = useFormSubmit(form, async (values) => {
    await record.mutateAsync(values)
    toast.success(t('answerDialog.done'))
  }, onClose)
  return (
    <FormProvider {...form}>
      <FormDialog title={t('answerDialog.title', { number: `\u2066${paper.id}\u2069` })} description={t('answerDialog.text')} submit={t('answerDialog.save')} {...dialog} onClose={onClose}>
        <ChoiceField name="outcome" label={t('answerDialog.outcome')} options={(['accepted', 'rejected'] as const).map((value) => ({ value, label: t(`answerDialog.${value}`) }))} />
        <TextField name="answered_on" label={t('answerDialog.date')} type="date" script="code" />
        {outcome === 'rejected' && <TextAreaField name="reason" label={t('answerDialog.reason')} hint={t('answerDialog.reasonHint')} />}
      </FormDialog>
    </FormProvider>
  )
}
