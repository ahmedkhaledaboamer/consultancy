import type { FormEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Spinner } from '@/components/common/spinner'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'

/** The body of a step with its back, save and next buttons. */
export function StepFrame({
  error,
  pending = false,
  next,
  isDraft,
  onBack,
  onSaveDraft,
  onSubmit,
  children,
}: {
  error?: string
  pending?: boolean
  next?: string
  isDraft: boolean
  onBack?: () => void
  onSaveDraft?: () => void
  onSubmit: () => void
  children?: ReactNode
}) {
  const { t } = useTranslation(['matters', 'common'])
  const submit = (event: FormEvent) => {
    event.preventDefault()
    // Dialogs inside a step have forms of their own, and React passes their submit events up to here.
    if (event.target === event.currentTarget) onSubmit()
  }
  return (
    <form noValidate className="grid gap-4" onSubmit={submit}>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {children}
      <div className="flex flex-wrap justify-between gap-2 border-t pt-4">
        <div>
          {onBack && (
            <Button type="button" variant="outline" onClick={onBack}>
              {t('wizard.back')}
            </Button>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {onSaveDraft && (
            <Button type="button" variant="outline" disabled={pending} onClick={onSaveDraft}>
              {t(isDraft ? 'wizard.saveDraft' : 'wizard.saveExit')}
            </Button>
          )}
          <Button type="submit" disabled={pending}>
            {pending && <Spinner />}
            {next ?? t('common:actions.next')}
          </Button>
        </div>
      </div>
    </form>
  )
}
