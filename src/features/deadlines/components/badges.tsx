import {
  AlarmClockIcon, AlarmClockOffIcon, CalendarClockIcon, CalendarIcon, CircleCheckIcon, CircleDashedIcon, ClockIcon,
  type LucideIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { StatusBadge, type Tone } from '@/components/common/status-badge'
import type { DeadlineListItem, Urgency, Verification } from '../types'

const URGENCY: Record<Urgency, { tone: Tone; icon: LucideIcon }> = {
  overdue: { tone: 'danger', icon: AlarmClockOffIcon },
  day_1: { tone: 'danger', icon: AlarmClockIcon },
  day_3: { tone: 'warning', icon: AlarmClockIcon },
  day_7: { tone: 'warning', icon: ClockIcon },
  day_14: { tone: 'neutral', icon: CalendarClockIcon },
  later: { tone: 'neutral', icon: CalendarIcon },
}

/** Urgency of an open deadline, or that it is completed. */
export function UrgencyBadge({ deadline }: { deadline: Pick<DeadlineListItem, 'urgency'> }) {
  const { t } = useTranslation('deadlines')
  if (!deadline.urgency) return <StatusBadge tone="success" icon={CircleCheckIcon}>{t('status.completed')}</StatusBadge>
  return <StatusBadge {...URGENCY[deadline.urgency]}>{t(`urgency.${deadline.urgency}`)}</StatusBadge>
}

export function VerificationBadge({ verification }: { verification: Verification }) {
  const { t } = useTranslation('deadlines')
  const verified = verification === 'verified'
  return (
    <StatusBadge tone={verified ? 'success' : 'warning'} icon={verified ? CircleCheckIcon : CircleDashedIcon}>
      {t(`verification.${verification}`)}
    </StatusBadge>
  )
}

/** Days left as the API counted them, in words. */
export function DaysText({ days }: { days: number | null }) {
  const { t } = useTranslation('deadlines')
  if (days === null) return t('status.completed')
  return days < 0 ? t('overdueBy', { count: -days }) : t('remaining', { count: days })
}
