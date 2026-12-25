import { useTranslation } from 'react-i18next'
import { StatusBadge } from '@/components/common/status-badge'
import { STATE_LOOK } from '../states'
import type { HearingState } from '../types'

export function HearingStateBadge({ state }: { state: HearingState }) {
  const { t } = useTranslation('hearings')
  const { tone, icon } = STATE_LOOK[state]
  return <StatusBadge tone={tone} icon={icon}>{t(`state.${state}`)}</StatusBadge>
}
