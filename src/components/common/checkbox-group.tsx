import { get, useFormContext } from 'react-hook-form'
import { useFieldError } from '@/lib/use-form-errors'
import { CheckboxField } from './fields'
import type { Option } from './filter-bar'

/** Several choices from one list. The form keeps the chosen values as an array. */
export function CheckboxGroup({ name, label, hint, options }: { name: string; label: string; hint?: string; options: Option[] }) {
  const { formState } = useFormContext()
  const error = useFieldError()(get(formState.errors, name))
  return (
    <fieldset className="grid content-start gap-2">
      <legend className="mb-2 text-sm leading-none font-medium">{label}</legend>
      {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      {options.map((option) => <CheckboxField key={option.value} name={name} value={option.value} label={option.label} />)}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </fieldset>
  )
}
