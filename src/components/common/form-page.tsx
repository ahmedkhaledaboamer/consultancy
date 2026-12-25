import type { FormEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Spinner } from './spinner'

/** The frame of a form that has a page of its own: the message at the top and the buttons at the end. */
export function FormPage({
  submit,
  cancelTo,
  pending,
  error,
  onSubmit,
  children,
}: {
  submit: string
  cancelTo: string
  pending: boolean
  error?: string
  onSubmit: (event: FormEvent) => void
  children: ReactNode
}) {
  const { t } = useTranslation()
  return (
    <form noValidate className="grid max-w-4xl grid-cols-[minmax(0,1fr)] gap-4" onSubmit={onSubmit}>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {children}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button asChild variant="outline">
          <Link to={cancelTo}>{t('actions.cancel')}</Link>
        </Button>
        <Button type="submit" disabled={pending}>
          {pending && <Spinner />}
          {submit}
        </Button>
      </div>
    </form>
  )
}
