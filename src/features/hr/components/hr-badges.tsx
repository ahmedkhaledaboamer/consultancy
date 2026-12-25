import {
  BadgeCheckIcon, BanknoteIcon, CircleCheckIcon, CircleXIcon, ClockAlertIcon, FilePenIcon, HourglassIcon, Undo2Icon, type LucideIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { StatusBadge, type Tone } from '@/components/common/status-badge'
import type { EmployeeDocument, ExpiryState, LeaveStatus, PayrollStatus } from '../types'

type Look = { tone: Tone; icon: LucideIcon }

const EXPIRY: Record<ExpiryState, Look> = {
  expired: { tone: 'danger', icon: CircleXIcon },
  expiring: { tone: 'warning', icon: ClockAlertIcon },
  valid: { tone: 'success', icon: BadgeCheckIcon },
}

export function ExpiryBadge({ state }: { state: ExpiryState }) {
  const { t } = useTranslation('hr')
  return <StatusBadge {...EXPIRY[state]}>{t(`document.state.${state}`)}</StatusBadge>
}

/** The state and the days, both worked out by the API. */
export function ExpiryText({ expiry }: { expiry: EmployeeDocument['expiry'] }) {
  const { t } = useTranslation('hr')
  const { state, days_remaining: days } = expiry
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <ExpiryBadge state={state} />
      {state !== 'valid' && (
        <span className="text-muted-foreground">{days === 0 ? t('document.today') : t(days < 0 ? 'document.overdue' : 'document.remaining', { count: Math.abs(days) })}</span>
      )}
    </span>
  )
}

const LEAVE: Record<LeaveStatus, Look> = {
  pending: { tone: 'warning', icon: HourglassIcon },
  approved: { tone: 'success', icon: CircleCheckIcon },
  rejected: { tone: 'danger', icon: CircleXIcon },
  withdrawn: { tone: 'neutral', icon: Undo2Icon },
}

export function LeaveStatusBadge({ status }: { status: LeaveStatus }) {
  const { t } = useTranslation('hr')
  return <StatusBadge {...LEAVE[status]}>{t(`leave.status.${status}`)}</StatusBadge>
}

const PAYROLL: Record<PayrollStatus, Look> = {
  draft: { tone: 'neutral', icon: FilePenIcon },
  submitted: { tone: 'warning', icon: HourglassIcon },
  approved: { tone: 'success', icon: CircleCheckIcon },
  paid: { tone: 'success', icon: BanknoteIcon },
}

export function PayrollStatusBadge({ status }: { status: PayrollStatus }) {
  const { t } = useTranslation('hr')
  return <StatusBadge {...PAYROLL[status]}>{t(`payroll.status.${status}`)}</StatusBadge>
}
