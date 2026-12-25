import type { ActivityItem, IsoDate, IsoDateTime, LocalizedText, MatterRef, Money, Person } from '@/lib/types'

/** "credited" is settled by a credit note instead of a payment. The API works out every status. */
export const INVOICE_STATUSES = ['draft', 'issued', 'partially_paid', 'paid', 'overdue', 'credited', 'cancelled'] as const
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number]

export const E_INVOICE_STATUSES = ['not_required', 'not_sent', 'pending', 'accepted', 'rejected'] as const
export type EInvoiceStatus = (typeof E_INVOICE_STATUSES)[number]

/** The reasons for a credit note in the rules for e-invoices. */
export const CREDIT_KINDS = ['price_changed', 'tax_error', 'cancelled', 'returned', 'supply_changed', 'volume_discount'] as const
export type CreditKind = (typeof CREDIT_KINDS)[number]

export const QUOTATION_STATUSES = ['draft', 'sent', 'accepted', 'declined', 'expired', 'converted'] as const
export type QuotationStatus = (typeof QUOTATION_STATUSES)[number]

export const PAYMENT_METHODS = ['bank_transfer', 'cheque', 'card', 'cash'] as const
/** How the client is asked to pay an invoice. */
export type PaymentMeans = (typeof PAYMENT_METHODS)[number]
/** Money from client funds arrives only through an approved transfer. */
export type PaymentMethod = PaymentMeans | 'client_funds'

export const LINE_KINDS = ['time', 'expense', 'fixed', 'milestone', 'retainer', 'other'] as const
export type LineKind = (typeof LINE_KINDS)[number]

export const DISCOUNT_TYPES = ['none', 'percent', 'amount'] as const
export type DiscountType = (typeof DISCOUNT_TYPES)[number]

export interface TaxCategory {
  code: string
  name: LocalizedText
  /** "5.00" */
  rate: string
}

export interface FirmProfile {
  name: LocalizedText
  address: LocalizedText
  trn: string
  licence: string
  phone: string
  email: string
  bank: { name: LocalizedText; account_name: LocalizedText; iban: string; swift: string }
  /** True while the tax details are stand-ins that must be replaced before real use. */
  placeholder: boolean
}

export interface BillingSettings {
  tax_categories: TaxCategory[]
  payment_terms_days: number
  firm: FirmProfile
}

/** Something that can go on an invoice. `max_amount` is set when it may be billed in parts. */
export interface BillableItem {
  kind: LineKind
  source_id: string
  description: LocalizedText
  date: IsoDate | null
  quantity: string
  unit_price: Money
  amount: Money
  max_amount: Money | null
  tax_category: string
  user: Person | null
}

export interface LineInput {
  kind: LineKind
  source_id: string | null
  description: string
  quantity: string
  unit_price: string
  discount_type: DiscountType
  discount_value: string
  tax_category: string
}

export interface InvoiceLine {
  id: string
  kind: LineKind
  source_id: string | null
  /** Null when the matter is confidential and the user may not see it. */
  description: LocalizedText | null
  /** Hours as "1:30" for time, otherwise a number. */
  quantity: string
  unit_price: Money
  discount_type: DiscountType
  discount_value: string
  discount: Money
  tax_category: string
  tax_rate: string
  net: Money
  vat: Money
  total: Money
}

export interface Totals {
  subtotal: Money
  discount: Money
  net: Money
  vat: Money
  total: Money
  /** VAT per category, for the tax summary. */
  taxes: { category: string; name: LocalizedText; rate: string; net: Money; vat: Money }[]
}

export interface Preview {
  lines: InvoiceLine[]
  totals: Totals
}

export interface Party {
  id: string
  name: LocalizedText
  address: LocalizedText
  trn: string | null
}

export interface InvoiceItem {
  id: string
  client: { id: string; name: LocalizedText }
  matter: MatterRef
  issued_on: IsoDate | null
  due_on: IsoDate | null
  days_overdue: number
  status: InvoiceStatus
  e_invoice: EInvoiceStatus
  total: Money
  balance: Money
}

export interface Payment {
  id: string
  paid_on: IsoDate
  amount: Money
  method: PaymentMethod
  reference: string
  recorded_by: Person
  /** A reversed transfer from client funds appears as a second, negative row. */
  reversal: boolean
}

export interface Receipt extends Payment {
  invoice: { id: string; total: Money; balance_after: Money }
  client: Party
  firm: FirmProfile
}

export interface CreditNoteItem {
  id: string
  invoice_id: string
  client: { id: string; name: LocalizedText }
  issued_on: IsoDate
  kind: CreditKind
  reason: LocalizedText | null
  e_invoice: EInvoiceStatus
  net: Money
  vat: Money
  total: Money
}

export interface Invoice extends Omit<InvoiceItem, 'client'> {
  client: Party
  supply_date: IsoDate
  payment_terms_days: number
  payment_means: PaymentMeans
  notes: LocalizedText
  quotation_id: string | null
  lines: InvoiceLine[]
  totals: Totals
  paid: Money
  credited: Money
  /** More was paid and credited than invoiced, so the firm owes the client this. */
  owed_to_client: Money | null
  payments: Payment[]
  credit_notes: CreditNoteItem[]
  created_by: Person
  created_at: IsoDateTime
  issued_by: Person | null
  cancelled: { by: Person; at: IsoDateTime; reason: LocalizedText } | null
  firm: FirmProfile
  activity: ActivityItem[]
  can: { edit: boolean; issue: boolean; cancel: boolean; pay: boolean; credit: boolean }
}

export interface CreditNote extends Omit<CreditNoteItem, 'client'> {
  client: Party
  matter: MatterRef
  invoice_issued_on: IsoDate
  /** The day of the change it is about. The time limit for sending it counts from here. */
  occurred_on: IsoDate
  /** The value before VAT that was invoiced, less earlier credit notes. */
  invoiced_net: Money
  /** What that value should have been. */
  correct_net: Money
  lines: InvoiceLine[]
  totals: Totals
  issued_by: Person
  firm: FirmProfile
}

export interface InvoiceInput {
  client_id: string
  matter_id: string
  supply_date: string
  payment_terms_days: string
  payment_means: string
  notes: string
  lines: LineInput[]
}

export interface PaymentInput {
  paid_on: string
  amount: string
  method: PaymentMethod
  reference: string
}

/** Amounts before VAT to credit, by line. */
export interface CreditInput {
  kind: string
  occurred_on: string
  reason: string
  lines: { line_id: string; net: string }[]
}

export interface QuotationItem {
  id: string
  client: { id: string; name: LocalizedText }
  matter: MatterRef
  title: LocalizedText | null
  created_on: IsoDate
  valid_until: IsoDate
  status: QuotationStatus
  total: Money
}

export interface Quotation extends QuotationItem {
  lines: InvoiceLine[]
  totals: Totals
  notes: LocalizedText
  invoice_id: string | null
  created_by: Person
  sent_at: IsoDateTime | null
  accepted_at: IsoDateTime | null
  can: { edit: boolean; send: boolean; decide: boolean; convert: boolean }
}

export interface QuotationInput {
  client_id: string
  matter_id: string
  title: string
  valid_until: string
  notes: string
  lines: LineInput[]
}

export interface Expense {
  id: string
  matter: MatterRef
  client: { id: string; name: LocalizedText }
  date: IsoDate
  description: LocalizedText | null
  amount: Money
  tax_category: string
  recorded_by: Person
  status: 'unbilled' | 'on_draft' | 'billed'
  invoice_id: string | null
  can_edit: boolean
}

export interface ExpenseInput {
  matter_id: string
  date: string
  description: string
  amount: string
  tax_category: string
}

export const AGING_BUCKETS = ['current', 'd1_30', 'd31_60', 'd61_90', 'd90_plus'] as const
export type AgingBucket = (typeof AGING_BUCKETS)[number]

export interface AgingReport {
  as_of: IsoDate
  rows: { client: { id: string; name: LocalizedText }; amounts: Record<AgingBucket, Money>; total: Money; invoices: number }[]
  totals: Record<AgingBucket, Money>
  total: Money
}

export interface BillingSummary {
  unbilled_time: Money
  unbilled_hours: string
  unbilled_expenses: Money
  invoiced: Money
  outstanding: Money
  overdue: Money
}

export interface InvoiceFilters {
  search?: string
  client?: string
  matter?: string
  status?: string
  sort?: string
  page?: number
  per_page?: number
}
