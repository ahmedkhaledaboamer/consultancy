import { zodResolver } from '@hookform/resolvers/zod'
import { CalculatorIcon } from 'lucide-react'
import { FormProvider, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { SelectField, TextAreaField, TextField } from '@/components/common/fields'
import { FileField } from '@/components/common/file-field'
import { FormDialog } from '@/components/common/form-dialog'
import { Notice } from '@/components/common/notice'
import { Spinner } from '@/components/common/spinner'
import { Button } from '@/components/ui/button'
import { useConsultants } from '@/features/clients/hooks'
import { applyServerErrors } from '@/lib/form-errors'
import { useApiErrorMessage } from '@/lib/use-form-errors'
import { useFormat } from '@/lib/use-format'
import { useSubmit } from '@/lib/use-submit'
import { useChangeDates, useCompleteDeadline, useReassignDeadline, useRecalculate } from '../hooks'
import { completionSchema, datesSchema, responsibleSchema } from '../schemas'
import type { CompletionInput, Deadline } from '../types'

interface DialogProps {
  deadline: Deadline
  onClose: () => void
}

export function ChangeDatesDialog({ deadline, onClose }: DialogProps) {
  const { t } = useTranslation(['deadlines', 'common'])
  const errorMessage = useApiErrorMessage()
  const change = useChangeDates(deadline.id)
  const recalculate = useRecalculate(deadline.id)
  const form = useForm({
    resolver: zodResolver(datesSchema),
    defaultValues: { start_on: deadline.start_on, due_on: deadline.due_on, reason: '' },
  })
  const { error, setError, submit, pending } = useSubmit(form, async (values) => {
    await change.mutateAsync(values)
    toast.success(t('change.done'))
    onClose()
  })

  const workOut = async () => {
    if (!(await form.trigger('start_on'))) return
    setError(undefined)
    try {
      const { due_on } = await recalculate.mutateAsync(form.getValues('start_on'))
      form.setValue('due_on', due_on, { shouldDirty: true, shouldValidate: true })
    } catch (failure) {
      if (!applyServerErrors(form, failure)) setError(errorMessage(failure))
    }
  }

  return (
    <FormProvider {...form}>
      <FormDialog
        title={t('change.title')}
        description={t('change.description')}
        submit={t('change.action')}
        dirty={form.formState.isDirty}
        pending={pending}
        error={error}
        onSubmit={submit}
        onClose={onClose}
      >
        <TextField name="start_on" label={t('list.start')} type="date" script="code" />
        {deadline.rule && (
          <Button type="button" variant="outline" className="h-auto min-h-8 py-1.5 whitespace-normal" disabled={recalculate.isPending} onClick={() => void workOut()}>
            {recalculate.isPending ? <Spinner /> : <CalculatorIcon />}
            {t('change.recalculate')}
          </Button>
        )}
        <TextField name="due_on" label={t('list.due')} type="date" script="code" />
        <TextAreaField name="reason" label={t('common:form.reason')} hint={t('common:form.reasonHint')} />
      </FormDialog>
    </FormProvider>
  )
}

export function ReassignDialog({ deadline, onClose }: DialogProps) {
  const { t } = useTranslation('deadlines')
  const format = useFormat()
  const people = useConsultants().data
  const reassign = useReassignDeadline(deadline.id)
  const form = useForm({ resolver: zodResolver(responsibleSchema), defaultValues: { responsible_id: deadline.responsible.id } })
  const { error, submit, pending } = useSubmit(form, async ({ responsible_id }) => {
    await reassign.mutateAsync(responsible_id)
    toast.success(t('reassign.done'))
    onClose()
  })
  return (
    <FormProvider {...form}>
      <FormDialog
        title={t('reassign.title')}
        submit={t('reassign.action')}
        dirty={form.formState.isDirty}
        pending={pending}
        error={error}
        onSubmit={submit}
        onClose={onClose}
      >
        <SelectField
          key={String(Boolean(people))}
          name="responsible_id"
          label={t('list.responsible')}
          options={(people ?? []).map(({ id, name }) => ({ value: id, label: format.text(name) }))}
        />
      </FormDialog>
    </FormProvider>
  )
}

export function CompleteDialog({ deadline, onClose }: DialogProps) {
  const { t } = useTranslation('deadlines')
  const complete = useCompleteDeadline(deadline.id)
  const form = useForm({ resolver: zodResolver(completionSchema), defaultValues: { note: '', proof: null } as CompletionInput })
  const { error, submit, pending } = useSubmit(form, async (values) => {
    await complete.mutateAsync(values)
    toast.success(t('complete.done'))
    onClose()
  })
  return (
    <FormProvider {...form}>
      <FormDialog
        title={t('complete.title')}
        description={t('complete.description')}
        submit={t('complete.submit')}
        dirty={form.formState.isDirty}
        pending={pending}
        error={error}
        onSubmit={submit}
        onClose={onClose}
      >
        {deadline.verification === 'unverified' && <Notice tone="warning" title={t('complete.unverified')} />}
        <TextAreaField name="note" label={t('complete.note')} />
        <FileField name="proof" label={t('complete.proof')} />
      </FormDialog>
    </FormProvider>
  )
}
