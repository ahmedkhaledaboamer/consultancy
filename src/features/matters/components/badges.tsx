import {
  CircleCheckIcon, CirclePauseIcon, FilePenIcon, FolderCheckIcon, LockIcon, ShieldQuestionIcon, type LucideIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { StatusBadge, type Tone } from '@/components/common/status-badge'
import type { MatterStatus } from '../types'

const STATUS: Record<MatterStatus, { tone: Tone; icon: LucideIcon }> = {
  draft: { tone: 'neutral', icon: FilePenIcon },
  conflict_review: { tone: 'warning', icon: ShieldQuestionIcon },
  active: { tone: 'success', icon: CircleCheckIcon },
  on_hold: { tone: 'warning', icon: CirclePauseIcon },
  closed: { tone: 'neutral', icon: FolderCheckIcon },
}

export function MatterStatusBadge({ status }: { status: MatterStatus }) {
  const { t } = useTranslation('matters')
  return <StatusBadge {...STATUS[status]}>{t(`status.${status}`)}</StatusBadge>
}

export function ConfidentialBadge() {
  const { t } = useTranslation()
  return (
    <StatusBadge tone="danger" icon={LockIcon}>
      {t('confidential.badge')}
    </StatusBadge>
  )
}
