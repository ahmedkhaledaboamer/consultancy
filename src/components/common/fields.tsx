import type { ChangeEvent, ReactNode } from 'react'
import { get, useFormContext } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { FormField } from '@/components/common/form-field'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import { useFieldError } from '@/lib/use-form-errors'
import { cn } from '@/lib/utils'
import type { Option } from './filter-bar'

// Fields for forms wrapped in FormProvider. `name` is the path of the value, such as "owners.0.percent".

interface FieldProps {
  name: string
  label: string
  hint?: string
  optional?: boolean
  className?: string
}

function useField(name: string) {
  const { register, formState } = useFormContext()
  const fieldError = useFieldError()
  return { input: register(name), error: fieldError(get(formState.errors, name)) }
}

/** "english" and "arabic" fix the direction of the text; "code" is for phones, emails and references. */
type Script = 'english' | 'arabic' | 'code'

export function TextField({
  script,
  type,
  inputMode,
  suffix,
  list,
  autoComplete = 'off',
  ...field
}: FieldProps & {
  script?: Script
  type?: 'text' | 'email' | 'tel' | 'date' | 'time'
  inputMode?: 'decimal' | 'numeric'
  suffix?: ReactNode
  /** Id of a datalist with suggestions. */
  list?: string
  autoComplete?: string
}) {
  const { input, error } = useField(field.name)
  return (
    <FormField {...field} error={error}>
      {(control) => (
        <div className="relative">
          <Input
            {...control}
            {...input}
            type={type ?? 'text'}
            inputMode={inputMode}
            list={list}
            autoComplete={autoComplete}
            dir={script === 'arabic' ? 'rtl' : script ? 'ltr' : undefined}
            lang={script === 'arabic' ? 'ar' : script === 'english' ? 'en' : undefined}
            className={cn(script === 'code' && 'rtl:text-right', suffix && 'pe-14 rtl:ps-14 rtl:pe-2.5')}
          />
          {suffix && (
            <span aria-hidden className="pointer-events-none absolute inset-y-0 end-2.5 flex items-center text-sm text-muted-foreground">
              {suffix}
            </span>
          )}
        </div>
      )}
    </FormField>
  )
}

export function MoneyField(props: FieldProps) {
  const { t } = useTranslation()
  return <TextField {...props} script="code" inputMode="decimal" suffix={t('form.currency')} />
}

export function TextAreaField(field: FieldProps) {
  const { input, error } = useField(field.name)
  return (
    <FormField {...field} error={error}>
      {(control) => <Textarea {...control} {...input} dir="auto" />}
    </FormField>
  )
}

export function SelectField({
  options,
  disabled,
  onChange,
  ...field
}: FieldProps & { options: Option[]; disabled?: boolean; onChange?: (value: string) => void }) {
  const { t } = useTranslation()
  const { input, error } = useField(field.name)
  const changed = (event: ChangeEvent<HTMLSelectElement>) => {
    void input.onChange(event)
    onChange?.(event.target.value)
  }
  return (
    <FormField {...field} error={error}>
      {(control) => (
        // Choices that arrive after the form need a new element, or the saved choice stays invisible.
        <NativeSelect key={options.length > 0 ? 'ready' : 'waiting'} {...control} {...input} onChange={changed} disabled={disabled}>
          <option value="">{t('form.choose')}</option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </NativeSelect>
      )}
    </FormField>
  )
}

export function CheckboxField({ name, label, hint, value }: { name: string; label: string; hint?: string; value?: string }) {
  const { input } = useField(name)
  return (
    <label className="flex items-start gap-2.5 text-sm">
      <Checkbox {...input} value={value} className="mt-0.5" />
      <span>
        <span className="font-medium">{label}</span>
        {hint && <span className="block text-muted-foreground">{hint}</span>}
      </span>
    </label>
  )
}

/** A small set of choices that are all worth seeing at once. */
export function ChoiceField({
  name,
  label,
  options,
}: {
  name: string
  label: string
  options: (Option & { hint?: string; disabled?: boolean })[]
}) {
  const { input, error } = useField(name)
  return (
    <fieldset className="grid gap-1.5">
      <legend className="mb-1.5 text-sm leading-none font-medium">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            className="flex min-w-32 flex-1 cursor-pointer items-start gap-2 rounded-lg border border-input px-3 py-2 text-sm has-checked:border-primary has-checked:bg-accent has-focus-visible:ring-3 has-focus-visible:ring-ring/50 has-disabled:cursor-not-allowed has-disabled:opacity-60"
          >
            <input type="radio" value={option.value} disabled={option.disabled} {...input} className="mt-0.5 size-4 shrink-0 accent-primary outline-none" />
            <span>
              <span className="font-medium">{option.label}</span>
              {option.hint && <span className="block text-muted-foreground">{option.hint}</span>}
            </span>
          </label>
        ))}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  )
}

export function FieldGroup({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <fieldset className="grid gap-4 rounded-lg border bg-card p-4">
      {/* Without a box of its own the legend is laid out like a heading instead of sitting on the border. */}
      <legend className="contents">
        <span className="font-semibold">{title}</span>
      </legend>
      {description && <p className="-mt-3 text-sm text-muted-foreground">{description}</p>}
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  )
}
