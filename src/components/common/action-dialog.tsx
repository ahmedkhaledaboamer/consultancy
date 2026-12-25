import { useState, type ReactNode } from 'react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { useApiErrorMessage } from '@/lib/use-form-errors'
import { ConfirmDialog } from './confirm-dialog'

/** Asks before an action, shows what it affects, and stays open to explain it when the API refuses. */
export function ActionDialog({
  facts = [],
  onConfirm,
  onClose,
  children,
  ...text
}: {
  title: string
  description: string
  confirm: string
  destructive?: boolean
  /** What the user is agreeing to, such as the client and the amount. */
  facts?: { label: string; value: ReactNode }[]
  onConfirm: () => Promise<unknown>
  onClose: () => void
  children?: ReactNode
}) {
  const errorMessage = useApiErrorMessage()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string>()
  const run = async () => {
    setPending(true)
    setError(undefined)
    try {
      await onConfirm()
      onClose()
    } catch (failure) {
      setError(errorMessage(failure))
      setPending(false)
    }
  }
  return (
    <ConfirmDialog open {...text} pending={pending} onCancel={() => !pending && onClose()} onConfirm={() => void run()}>
      {facts.length > 0 && (
        <dl className="grid gap-2 rounded-lg border bg-muted/50 p-3 text-start text-sm">
          {facts.map(({ label, value }) => (
            <div key={label} className="flex items-baseline justify-between gap-4">
              <dt className="shrink-0 text-muted-foreground">{label}</dt>
              <dd className="min-w-0 text-end font-medium break-words">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {children}
      {error && (
        <Alert variant="destructive" className="text-start">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
    </ConfirmDialog>
  )
}
