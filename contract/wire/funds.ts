import type { InvoiceItem } from '@/features/billing/types'
import type { Money } from '@/lib/types'

export interface PayableInvoices {
  /** What a transfer may take: the balance less what is promised to pending movements. */
  available: Money
  invoices: InvoiceItem[]
}
