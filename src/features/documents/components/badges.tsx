import {
  CalendarClockIcon, CircleCheckIcon, CircleXIcon, FilePenIcon, GlobeIcon, LockIcon, PenLineIcon,
  SearchCheckIcon, type LucideIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { StatusBadge, type Tone } from '@/components/common/status-badge'
import { useFormat } from '@/lib/use-format'
import { FILE_ICONS } from '../file-icons'
import type { ContractAlert, DocumentItem, DocumentStatus, FileKind } from '../types'

const STATUS: Record<DocumentStatus, { tone: Tone; icon: LucideIcon }> = {
  draft: { tone: 'neutral', icon: FilePenIcon },
  in_review: { tone: 'warning', icon: SearchCheckIcon },
  approved: { tone: 'success', icon: CircleCheckIcon },
  signed: { tone: 'success', icon: PenLineIcon },
  expired: { tone: 'danger', icon: CircleXIcon },
}

export function DocumentStatusBadge({ status }: { status: DocumentStatus }) {
  const { t } = useTranslation('documents')
  return <StatusBadge {...STATUS[status]}>{t(`status.${status}`)}</StatusBadge>
}

/** Confidential, shared and archived, where they apply. */
export function DocumentFlags({ document }: { document: Pick<DocumentItem, 'confidential' | 'shared_with_client' | 'archived'> }) {
  const { t } = useTranslation(['documents', 'common'])
  return (
    <>
      {document.confidential && <StatusBadge tone="danger" icon={LockIcon}>{t('common:confidential.badge')}</StatusBadge>}
      {document.shared_with_client && <StatusBadge tone="neutral" icon={GlobeIcon}>{t('shared')}</StatusBadge>}
      {document.archived && <StatusBadge tone="neutral">{t('archived')}</StatusBadge>}
    </>
  )
}

export function AlertBadge({ alert, endsOn }: { alert: ContractAlert; endsOn?: string }) {
  const { t } = useTranslation('documents')
  const format = useFormat()
  const date = alert.state === 'notice' ? alert.notice_by : endsOn
  return (
    <StatusBadge tone={alert.state === 'expired' ? 'danger' : 'warning'} icon={CalendarClockIcon}>
      {date
        ? t(`alert.${alert.state}`, { date: format.date(date) })
        : alert.state === 'expired' ? t('status.expired') : t('alert.days', { count: alert.days_remaining })}
    </StatusBadge>
  )
}

export function FileKindIcon({ kind, className }: { kind: FileKind; className?: string }) {
  const Icon = FILE_ICONS[kind]
  return <Icon aria-hidden className={className ?? 'size-4 shrink-0 text-muted-foreground'} />
}
