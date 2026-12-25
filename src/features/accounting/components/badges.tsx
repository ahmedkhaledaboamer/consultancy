import { CircleCheckIcon, FilePenIcon, Undo2Icon, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { StatusBadge, type Tone } from '@/components/common/status-badge'
import type { EntryStatus } from '../types'

const LOOK: Record<EntryStatus, { tone: Tone; icon: LucideIcon }> = {
  draft: { tone: 'neutral', icon: FilePenIcon },
  posted: { tone: 'success', icon: CircleCheckIcon },
  reversed: { tone: 'warning', icon: Undo2Icon },
}

export function EntryStatusBadge({ status }: { status: EntryStatus }) {
  const { t } = useTranslation('accounting')
  return <StatusBadge {...LOOK[status]}>{t(`status.${status}`)}</StatusBadge>
}
