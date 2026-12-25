import { useId, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

interface ControlProps {
  id: string
  'aria-invalid': boolean
  'aria-describedby': string | undefined
}

/** Label, control and error message, wired together for assistive technology. */
export function FormField({
  label,
  hint,
  optional = false,
  error,
  action,
  className,
  children,
}: {
  label: string
  hint?: string
  optional?: boolean
  error?: string
  action?: ReactNode
  className?: string
  children: (control: ControlProps) => ReactNode
}) {
  const { t } = useTranslation()
  const id = useId()
  const errorId = `${id}-error`
  const hintId = `${id}-hint`
  const description = [error && errorId, hint && hintId].filter(Boolean).join(' ') || undefined
  return (
    <div className={cn('grid content-start gap-1.5', className)}>
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id}>
          {label}
          {optional && <span className="font-normal text-muted-foreground">({t('form.optional')})</span>}
        </Label>
        {action}
      </div>
      {children({ id, 'aria-invalid': Boolean(error), 'aria-describedby': description })}
      {hint && (
        <p id={hintId} className="text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
