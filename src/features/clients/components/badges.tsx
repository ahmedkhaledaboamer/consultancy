import { ArchiveIcon, CircleAlertIcon, CircleCheckIcon, CircleDashedIcon, CircleXIcon, FlameIcon, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { StatusBadge, type Tone } from '@/components/common/status-badge'
import type { ClientStatus, KycStatus, RiskLevel } from '../types'

interface Look {
  tone: Tone
  icon?: LucideIcon
}

const KYC: Record<KycStatus, Look> = {
  pending: { tone: 'warning', icon: CircleDashedIcon },
  approved: { tone: 'success', icon: CircleCheckIcon },
  rejected: { tone: 'danger', icon: CircleXIcon },
  expired: { tone: 'danger', icon: CircleAlertIcon },
}

export function KycBadge({ status, full = false }: { status: KycStatus; full?: boolean }) {
  const { t } = useTranslation('clients')
  return <StatusBadge {...KYC[status]}>{t(full ? `kycStatusFull.${status}` : `kycStatus.${status}`)}</StatusBadge>
}

const RISK: Record<RiskLevel, Look> = {
  low: { tone: 'neutral' },
  medium: { tone: 'warning', icon: CircleAlertIcon },
  high: { tone: 'danger', icon: FlameIcon },
}

export function RiskBadge({ risk, full = false }: { risk: RiskLevel | null; full?: boolean }) {
  const { t } = useTranslation('clients')
  if (!risk) return <StatusBadge tone="neutral">{t('risk.none')}</StatusBadge>
  return <StatusBadge {...RISK[risk]}>{t(full ? `riskFull.${risk}` : `risk.${risk}`)}</StatusBadge>
}

export function ClientStatusBadge({ status }: { status: ClientStatus }) {
  const { t } = useTranslation('clients')
  return (
    <StatusBadge tone="neutral" icon={status === 'archived' ? ArchiveIcon : undefined}>
      {t(`status.${status}`)}
    </StatusBadge>
  )
}
