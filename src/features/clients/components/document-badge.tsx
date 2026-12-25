import { CircleAlertIcon, CircleCheckIcon, CircleDashedIcon, CircleXIcon, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { StatusBadge, type Tone } from '@/components/common/status-badge'
import type { KycDocument } from '../types'

const LOOK: Record<KycDocument['state'], { tone: Tone; icon: LucideIcon }> = {
  missing: { tone: 'neutral', icon: CircleDashedIcon },
  valid: { tone: 'success', icon: CircleCheckIcon },
  expiring: { tone: 'warning', icon: CircleAlertIcon },
  expired: { tone: 'danger', icon: CircleXIcon },
}

export function DocumentBadge({ document: { state, days_remaining } }: { document: KycDocument }) {
  const { t } = useTranslation('clients')
  const label =
    state === 'expiring' && days_remaining !== null
      ? t('documents.expiresIn', { count: days_remaining })
      : t(`documents.state.${state}`)
  return <StatusBadge {...LOOK[state]}>{label}</StatusBadge>
}
