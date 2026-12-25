import type { EInvoiceCounts } from '@/features/einvoicing/types'
import type { IsoDate } from '@/lib/types'

/** Added to `meta` of the list. */
export interface EInvoiceListMeta {
  /** Of everything that was issued, whatever the filters. */
  counts: EInvoiceCounts
  /** The day from which e-invoices are needed. Null while no day is decided. */
  starts_on: IsoDate | null
}
