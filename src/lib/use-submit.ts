import { useState, type FormEvent } from 'react'
import type { FieldValues, UseFormReturn } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { applyServerErrors } from './form-errors'
import { useApiErrorMessage } from './use-form-errors'

/**
 * Saves a form once at a time. What the API refuses goes to the fields it is about, and anything else
 * becomes the message at the top of the form.
 */
export function useSubmit<Values extends FieldValues, Output extends FieldValues>(
  form: UseFormReturn<Values, unknown, Output>,
  save: (values: Output) => Promise<unknown>,
) {
  const { t } = useTranslation()
  const errorMessage = useApiErrorMessage()
  const [error, setError] = useState<string>()
  const handler = form.handleSubmit(
    async (values) => {
      setError(undefined)
      try {
        await save(values)
      } catch (failure) {
        setError(applyServerErrors(form, failure) ? t('states.fixErrors') : errorMessage(failure))
      }
    },
    () => setError(t('states.fixErrors')),
  )
  return { error, setError, submit: (event: FormEvent) => void handler(event), pending: form.formState.isSubmitting }
}
