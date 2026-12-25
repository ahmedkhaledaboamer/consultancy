import type { FieldValues, Path, UseFormReturn } from 'react-hook-form'
import { ApiError } from '@/lib/api-client'

/**
 * Copies a Laravel 422 response onto the matching form fields.
 * Returns false when the error is not about a field this form shows.
 */
export function applyServerErrors<T extends FieldValues>(
  form: Pick<UseFormReturn<T>, 'setError' | 'getValues'>,
  error: unknown,
): boolean {
  if (!(error instanceof ApiError) || error.status !== 422) return false
  const known = Object.keys(form.getValues())
  let applied = false
  for (const [field, messages] of Object.entries(error.errors)) {
    const message = messages[0]
    // Nested fields arrive as "details.court".
    if (!message || !known.includes(field.split('.')[0]!)) continue
    form.setError(field as Path<T>, { type: 'server', message }, { shouldFocus: !applied })
    applied = true
  }
  return applied
}
