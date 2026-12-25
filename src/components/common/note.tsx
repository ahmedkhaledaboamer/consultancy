import { InfoIcon, LandmarkIcon, LockIcon, TriangleAlertIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

const TONES = {
  info: { icon: InfoIcon, className: 'bg-card' },
  locked: { icon: LockIcon, className: 'bg-muted' },
  warning: { icon: TriangleAlertIcon, className: 'border-warning/40 bg-warning-soft text-warning' },
  /** Only for money held for clients. */
  funds: { icon: LandmarkIcon, className: 'border-brand/40 bg-brand-soft' },
}

export function Note({ tone = 'info', className, children }: { tone?: keyof typeof TONES; className?: string; children: ReactNode }) {
  const { icon: Icon, className: look } = TONES[tone]
  return (
    <div role="note" className={cn('flex gap-2.5 rounded-lg border p-3 text-sm', look, className)}>
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  )
}
