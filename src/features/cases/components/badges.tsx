import {
  ActivityIcon, ArchiveIcon, FileCheckIcon, FilePenIcon, GavelIcon, HandshakeIcon, HourglassIcon, ScaleIcon, ThumbsDownIcon,
  TrophyIcon, type LucideIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Reference } from '@/components/common/date-text'
import { StatusBadge, type Tone } from '@/components/common/status-badge'
import type { CaseRef, CaseStatus, JudgmentOutcome } from '../types'

const STATUS: Record<CaseStatus, { tone: Tone; icon: LucideIcon }> = {
  preparing: { tone: 'neutral', icon: FilePenIcon },
  filed: { tone: 'neutral', icon: FileCheckIcon },
  ongoing: { tone: 'success', icon: ActivityIcon },
  reserved: { tone: 'warning', icon: HourglassIcon },
  judged: { tone: 'neutral', icon: GavelIcon },
  closed: { tone: 'neutral', icon: ArchiveIcon },
}

export function CaseStatusBadge({ status }: { status: CaseStatus }) {
  const { t } = useTranslation('cases')
  return <StatusBadge {...STATUS[status]}>{t(`status.${status}`)}</StatusBadge>
}

const OUTCOME: Record<JudgmentOutcome, { tone: Tone; icon: LucideIcon }> = {
  won: { tone: 'success', icon: TrophyIcon },
  lost: { tone: 'danger', icon: ThumbsDownIcon },
  partial: { tone: 'warning', icon: ScaleIcon },
  settled: { tone: 'neutral', icon: HandshakeIcon },
}

export function OutcomeBadge({ outcome }: { outcome: JudgmentOutcome }) {
  const { t } = useTranslation('cases')
  return <StatusBadge {...OUTCOME[outcome]}>{t(`outcome.${outcome}`)}</StatusBadge>
}

export function CaseNumber({ value }: { value: string | null }) {
  const { t } = useTranslation('cases')
  return value ? <Reference value={value} /> : t('noNumber')
}

export const CaseLink = ({ row }: { row: Pick<CaseRef, 'id' | 'case_number'> }) => (
  <Link to={`/cases/${row.id}`} className="text-primary underline-offset-4 hover:underline">
    <CaseNumber value={row.case_number} />
  </Link>
)
