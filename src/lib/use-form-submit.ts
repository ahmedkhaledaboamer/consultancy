import { useState, type FormEvent } from 'react'
import type { FieldValues, UseFormReturn } from 'react-hook-form'
import { applyServerErrors } from './form-errors'
import { useApiErrorMessage } from './use-form-errors'

/** Submits a form in a dialog: field errors go to their fields, everything else into `error`. */
export function useFormSubmit<T extends FieldValues, Output>(
  form: UseFormReturn<T, unknown, Output>,
  save: (values: Output) => Promise<unknown>,
  onDone: () => void,
) {
  const errorMessage = useApiErrorMessage()
  const [error, setError] = useState<string>()
  const submit = form.handleSubmit(async (values) => {
    setError(undefined)
    try {
      await save(values)
      onDone()
    } catch (failure) {
      if (!applyServerErrors(form as unknown as UseFormReturn<T>, failure)) setError(errorMessage(failure))
    }
  })
  return {
    dirty: form.formState.isDirty,
    pending: form.formState.isSubmitting,
    error,
    onSubmit: (event: FormEvent) => void submit(event),
  }
}
