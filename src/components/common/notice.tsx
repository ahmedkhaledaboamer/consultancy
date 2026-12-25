import { InfoIcon, TriangleAlertIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

const TONES = {
  info: { look: 'bg-card', icon: InfoIcon },
  warning: { look: 'border-warning/40 bg-warning-soft text-warning', icon: TriangleAlertIcon },
  danger: { look: 'border-destructive/40 bg-danger-soft text-destructive', icon: TriangleAlertIcon },
}

/** Something the user should know before going on. It is part of the page, not an alert that interrupts. */
export function Notice({
  tone,
  title,
  action,
  children,
}: {
  tone: keyof typeof TONES
  title: string
  action?: ReactNode
  children?: ReactNode
}) {
  const { look, icon: Icon } = TONES[tone]
  return (
    <div role="note" className={cn('flex flex-wrap items-start gap-x-4 gap-y-2 rounded-lg border p-3 text-sm', look)}>
      <div className="flex min-w-0 flex-1 basis-60 gap-2.5">
        <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
        <div className="min-w-0">
          <p className="font-medium">{title}</p>
          {children}
        </div>
      </div>
      {action}
    </div>
  )
}
