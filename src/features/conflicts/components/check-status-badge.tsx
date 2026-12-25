import { CircleCheckIcon, CircleDashedIcon, CircleXIcon, UserCheckIcon, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { StatusBadge, type Tone } from '@/components/common/status-badge'
import type { CheckStatus, MatchLevel } from '../types'

const STATUS: Record<CheckStatus, { tone: Tone; icon: LucideIcon }> = {
  open: { tone: 'neutral', icon: CircleDashedIcon },
  clear: { tone: 'success', icon: CircleCheckIcon },
  conflict: { tone: 'danger', icon: CircleXIcon },
  partner_review: { tone: 'warning', icon: UserCheckIcon },
}

export function CheckStatusBadge({ status }: { status: CheckStatus }) {
  const { t } = useTranslation('conflicts')
  return <StatusBadge {...STATUS[status]}>{t(`status.${status}`)}</StatusBadge>
}

const LEVEL: Record<MatchLevel, Tone> = { exact: 'danger', strong: 'warning', possible: 'neutral' }

export function MatchLevelBadge({ level }: { level: MatchLevel }) {
  const { t } = useTranslation('conflicts')
  return <StatusBadge tone={LEVEL[level]}>{t(`level.${level}`)}</StatusBadge>
}
