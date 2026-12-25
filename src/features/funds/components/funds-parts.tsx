import {
  ArrowDownLeftIcon, ArrowUpRightIcon, CircleCheckIcon, CircleXIcon, HourglassIcon, LockIcon, type LucideIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Money, Ref } from '@/components/common/money'
import { Note } from '@/components/common/note'
import { StatusBadge, type Tone } from '@/components/common/status-badge'
import { useFormat } from '@/lib/use-format'
import type { FundMovement, MovementStatus } from '../types'

/** Client money has its own look everywhere: a brass edge, so it is never taken for the firm's income. */
export function FundsBox({ label, className = '', children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <section aria-label={label} className={`min-w-0 overflow-hidden rounded-lg border border-t-4 border-t-brand bg-card ${className}`}>
      {children}
    </section>
  )
}

export function FundsNotice() {
  const { t } = useTranslation('funds')
  return <Note tone="funds">{t('notice')}</Note>
}

const STATUS: Record<MovementStatus, { tone: Tone; icon: LucideIcon }> = {
  pending: { tone: 'warning', icon: HourglassIcon },
  posted: { tone: 'success', icon: CircleCheckIcon },
  rejected: { tone: 'danger', icon: CircleXIcon },
}

export function MovementStatusBadge({ status }: { status: MovementStatus }) {
  const { t } = useTranslation('funds')
  return <StatusBadge {...STATUS[status]}>{t(`status.${status}`)}</StatusBadge>
}

export function MovementType({ movement }: { movement: FundMovement }) {
  const { t } = useTranslation('funds')
  const Icon = movement.direction === 'in' ? ArrowDownLeftIcon : ArrowUpRightIcon
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <Icon aria-hidden className="size-3.5 text-muted-foreground rtl:-scale-x-100" />
      {t(`type.${movement.type}`)}
    </span>
  )
}

/** Money out carries a minus sign, so direction never depends on an icon alone. */
export function SignedAmount({ movement }: { movement: Pick<FundMovement, 'direction' | 'amount'> }) {
  return <span dir="ltr" className="whitespace-nowrap">{movement.direction === 'out' ? '−' : '+'}<Money value={movement.amount} /></span>
}

export function MovementReason({ movement }: { movement: FundMovement }) {
  const { t } = useTranslation('funds')
  const format = useFormat()
  return (
    <span className="grid gap-0.5 whitespace-normal">
      <span>
        {movement.reason
          ? <bdi>{format.text(movement.reason)}</bdi>
          : <span className="inline-flex items-center gap-1 text-muted-foreground"><LockIcon aria-hidden className="size-3.5" />{t('movement.hidden')}</span>}
      </span>
      <span className="text-muted-foreground"><Ref>{movement.reference}</Ref></span>
      {movement.reverses && <span className="text-muted-foreground">{t('movement.reversalOf', { number: `\u2066${movement.reverses}\u2069` })}</span>}
      {movement.reversed_by && <span className="text-warning">{t('movement.reversedBy', { number: `\u2066${movement.reversed_by}\u2069` })}</span>}
      {movement.rejection && <span className="text-destructive">{t('movement.rejectedFor', { reason: format.text(movement.rejection) })}</span>}
    </span>
  )
}

