import { useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Spinner } from '@/components/common/spinner'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { DiscardDialog } from './confirm-dialog'

/** A short form in a dialog. Mount it when it opens, so it always starts from fresh values. */
export function FormDialog({
  title,
  description,
  submit,
  destructive = false,
  dirty,
  pending,
  error,
  onSubmit,
  onClose,
  children,
}: {
  title: string
  description?: string
  submit: string
  destructive?: boolean
  dirty: boolean
  pending: boolean
  error?: string
  onSubmit: (event: FormEvent) => void
  onClose: () => void
  children: ReactNode
}) {
  const { t } = useTranslation()
  const [leaving, setLeaving] = useState(false)
  const close = () => (dirty && !pending ? setLeaving(true) : onClose())
  return (
    <>
      <Dialog open onOpenChange={(open) => !open && close()}>
        <DialogContent
          className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-lg"
          {...(!description && { 'aria-describedby': undefined })}
        >
          <DialogTitle className="pe-8 leading-snug">{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
          <form noValidate className="grid gap-4" onSubmit={onSubmit}>
            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            {children}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button type="button" variant="outline" onClick={close}>
                {t('actions.cancel')}
              </Button>
              <Button type="submit" variant={destructive ? 'destructive' : 'default'} disabled={pending}>
                {pending && <Spinner />}
                {submit}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
      <DiscardDialog open={leaving} onStay={() => setLeaving(false)} onLeave={onClose} />
    </>
  )
}
