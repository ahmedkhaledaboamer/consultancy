import type { FirmProfile, InvoiceLine, Party, PaymentMethod, Totals } from '@/features/billing/types'
import type { DocumentCategory, FileKind } from '@/features/documents/types'
import type { MatterType } from '@/features/matters/types'
import type { IsoDate, IsoDateTime, LocalizedText, Money } from '@/lib/types'

// Only what a client may read. Nothing internal has a field here, so it cannot slip through.

export const PORTAL_INVOICE_STATUSES = ['due', 'partially_paid', 'overdue', 'paid', 'credited'] as const
export type PortalInvoiceStatus = (typeof PORTAL_INVOICE_STATUSES)[number]

export interface PortalHearing {
  id: string
  starts_at: IsoDateTime
  type: LocalizedText
  court: LocalizedText
  matter: { id: string; title: LocalizedText }
}

export interface PortalSummary {
  client: LocalizedText
  open_matters: number
  outstanding: Money
  overdue_invoices: number
  documents: number
  /** Money the firm holds for the client. */
  held: Money
  next_hearing: PortalHearing | null
  firm: Pick<FirmProfile, 'name' | 'phone' | 'email'>
}

export interface PortalMatter {
  id: string
  title: LocalizedText
  type: MatterType | null
  status: 'open' | 'on_hold' | 'closed'
  opened_on: IsoDate
  consultant: LocalizedText
}

export interface PortalMatterDetail extends PortalMatter {
  held: Money
  hearings: PortalHearing[]
  documents: PortalDocument[]
  invoices: PortalInvoice[]
}

export interface PortalDocument {
  id: string
  title: LocalizedText
  category: DocumentCategory
  matter: { id: string; title: LocalizedText } | null
  file_name: string
  kind: FileKind
  size: number
  shared_at: IsoDateTime
}

export interface PortalInvoice {
  id: string
  matter: { id: string; title: LocalizedText }
  issued_on: IsoDate
  due_on: IsoDate
  status: PortalInvoiceStatus
  total: Money
  balance: Money
}

export interface PortalInvoiceDetail extends PortalInvoice {
  supply_date: IsoDate
  client: Party
  /** Recorded time is one line for each tax rate, without what was done. */
  lines: InvoiceLine[]
  totals: Totals
  paid: Money
  credited: Money
  payments: { id: string; paid_on: IsoDate; amount: Money; method: PaymentMethod }[]
  firm: FirmProfile
}
