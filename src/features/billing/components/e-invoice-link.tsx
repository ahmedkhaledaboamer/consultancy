import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { EInvoiceStatus } from '../types'
import { EInvoiceBadge } from './badges'

/** The status, leading to the e-invoice. Something that is not issued has none yet, so it only shows what to expect. */
export function EInvoiceLink({ id, status, issued = true }: { id: string; status: EInvoiceStatus; issued?: boolean }) {
  const { t } = useTranslation('billing')
  if (!issued) return <EInvoiceBadge status={status} />
  return (
    <Link to={`/billing/e-invoices/${id}`} aria-label={`${t(`eInvoice.${status}`)}, ${t('fields.eInvoice')} ${id}`} className="rounded-md underline-offset-4 hover:underline">
      <EInvoiceBadge status={status} />
    </Link>
  )
}
