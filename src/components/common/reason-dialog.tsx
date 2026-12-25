import { useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { FormProvider, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'
import { applyServerErrors } from '@/lib/form-errors'
import { useApiErrorMessage } from '@/lib/use-form-errors'
import { reason } from '@/lib/validation'
import { TextAreaField } from './fields'
import { FormDialog } from './form-dialog'

const schema = z.object({ reason })

/** Asks for the written reason that some decisions need. */
export function ReasonDialog({
  title,
  description,
  submit,
  destructive,
  onSubmit,
  onClose,
}: {
  title: string
  description: string
  submit: string
  destructive?: boolean
  onSubmit: (reason: string) => Promise<unknown>
  onClose: () => void
}) {
  const { t } = useTranslation()
  const errorMessage = useApiErrorMessage()
  const [error, setError] = useState<string>()
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { reason: '' } })
  const save = form.handleSubmit(async (values) => {
    setError(undefined)
    try {
      await onSubmit(values.reason)
      onClose()
    } catch (failure) {
      if (!applyServerErrors(form, failure)) setError(errorMessage(failure))
    }
  })
  return (
    <FormProvider {...form}>
      <FormDialog
        title={title}
        description={description}
        submit={submit}
        destructive={destructive}
        dirty={form.formState.isDirty}
        pending={form.formState.isSubmitting}
        error={error}
        onSubmit={(event) => void save(event)}
        onClose={onClose}
      >
        <TextAreaField name="reason" label={t('form.reason')} hint={t('form.reasonHint')} />
      </FormDialog>
    </FormProvider>
  )
}
