import {
  BanIcon, CircleCheckIcon, CircleDashedIcon, CircleMinusIcon, CircleXIcon, ClockAlertIcon, FilePenIcon, HourglassIcon, ReceiptTextIcon, SendIcon, Undo2Icon,
  type LucideIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { StatusBadge, type Tone } from '@/components/common/status-badge'
import type { EInvoiceStatus, InvoiceStatus, QuotationStatus } from '../types'

type Look = { tone: Tone; icon: LucideIcon }

const INVOICE: Record<InvoiceStatus, Look> = {
  draft: { tone: 'neutral', icon: FilePenIcon },
  issued: { tone: 'neutral', icon: SendIcon },
  partially_paid: { tone: 'warning', icon: CircleDashedIcon },
  paid: { tone: 'success', icon: CircleCheckIcon },
  overdue: { tone: 'danger', icon: ClockAlertIcon },
  credited: { tone: 'neutral', icon: Undo2Icon },
  cancelled: { tone: 'neutral', icon: BanIcon },
}

export function InvoiceStatusBadge({ status }: { status: InvoiceStatus }) {
  const { t } = useTranslation('billing')
  return <StatusBadge {...INVOICE[status]}>{t(`status.${status}`)}</StatusBadge>
}

const E_INVOICE: Record<EInvoiceStatus, Look> = {
  not_required: { tone: 'neutral', icon: CircleMinusIcon },
  not_sent: { tone: 'neutral', icon: CircleDashedIcon },
  pending: { tone: 'warning', icon: HourglassIcon },
  accepted: { tone: 'success', icon: CircleCheckIcon },
  rejected: { tone: 'danger', icon: CircleXIcon },
}

export function EInvoiceBadge({ status }: { status: EInvoiceStatus }) {
  const { t } = useTranslation('billing')
  return <StatusBadge {...E_INVOICE[status]}>{t(`eInvoice.${status}`)}</StatusBadge>
}

const QUOTATION: Record<QuotationStatus, Look> = {
  draft: { tone: 'neutral', icon: FilePenIcon },
  sent: { tone: 'warning', icon: SendIcon },
  accepted: { tone: 'success', icon: CircleCheckIcon },
  declined: { tone: 'danger', icon: CircleXIcon },
  expired: { tone: 'neutral', icon: ClockAlertIcon },
  converted: { tone: 'neutral', icon: ReceiptTextIcon },
}

export function QuotationStatusBadge({ status }: { status: QuotationStatus }) {
  const { t } = useTranslation('billing')
  return <StatusBadge {...QUOTATION[status]}>{t(`quotation.status.${status}`)}</StatusBadge>
}
