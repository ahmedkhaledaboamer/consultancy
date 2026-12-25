import type { CreditKind, EInvoiceStatus, PaymentMeans, Totals } from '@/features/billing/types'
import type { IsoDate, IsoDateTime, LocalizedText, MatterRef, Money, Person } from '@/lib/types'

/** Why no e-invoice is needed: the client is a private person, or the firm had not started yet. */
export const EXEMPTIONS = ['consumer', 'before_start'] as const
export type Exemption = (typeof EXEMPTIONS)[number]

/** `late` is anything that should have been sent by now. */
export const E_INVOICE_FILTERS = ['not_sent', 'late', 'pending', 'rejected', 'accepted', 'not_required'] as const

/** An issued invoice or credit note, seen as an e-invoice. */
export interface EInvoiceItem {
  /** The number of the invoice or credit note. */
  id: string
  kind: 'invoice' | 'credit_note'
  client: { id: string; name: LocalizedText }
  issued_on: IsoDate
  total: Money
  status: EInvoiceStatus
  exemption: Exemption | null
  /** The last day to send it. Null when it was sent or need not be. */
  send_by: IsoDate | null
  late: boolean
  sent_on: IsoDate | null
  /** The number the provider gave it. */
  reference: string | null
}

export interface EInvoiceCounts {
  not_sent: number
  late: number
  pending: number
  rejected: number
}

export interface EInvoiceSide {
  name: LocalizedText
  /** Where the network delivers, such as "0235:1002003001". */
  electronic_address: string
  trn: string | null
  address: LocalizedText
  city: LocalizedText
  /** The emirate, or the state or province abroad. */
  subdivision: LocalizedText
  /** ISO 3166 country code. */
  country: string
}

/** One line as it is sent: general words instead of what was done. */
export interface EInvoiceLine {
  id: string
  item: LocalizedText
  description: LocalizedText
  /** Hours as "1:30" when the unit is an hour. */
  quantity: string
  unit: 'hour' | 'one'
  unit_price: Money
  discount: Money
  net: Money
  tax_category: string
  tax_rate: string
  vat: Money
  total: Money
}

/** A detail that is missing and has to be there before it can be sent. */
export interface MissingDetail {
  side: 'seller' | 'buyer'
  field: 'address' | 'city' | 'subdivision'
}

export interface EInvoiceAttempt {
  sent_on: IsoDate
  reference: string
  by: Person
  at: IsoDateTime
  answer: { outcome: 'accepted' | 'rejected'; answered_on: IsoDate; reason: LocalizedText | null; by: Person; at: IsoDateTime } | null
}

export interface EInvoice extends EInvoiceItem {
  matter: MatterRef
  /** Null for a credit note, like the due date. */
  supply_date: IsoDate | null
  due_on: IsoDate | null
  payment_means: PaymentMeans
  /** For a credit note: what it corrects and why. */
  corrects: { invoice_id: string; issued_on: IsoDate; kind: CreditKind; occurred_on: IsoDate; accepted: boolean } | null
  /** Marks the rules ask for, worked out from the client and the lines. */
  marks: ('free_zone' | 'continuous_supply' | 'export')[]
  provider: string
  seller: EInvoiceSide & { licence: string; placeholder: boolean }
  buyer: EInvoiceSide & { on_network: boolean }
  lines: EInvoiceLine[]
  totals: Totals
  missing: MissingDetail[]
  attempts: EInvoiceAttempt[]
  /** `answer` stays true after an answer, to correct one that was recorded by mistake. */
  can: { send: boolean; answer: boolean }
}

export interface EInvoiceFilters {
  search?: string
  status?: string
  kind?: string
  sort?: string
  page?: number
}

export interface SubmissionInput {
  sent_on: string
  reference: string
}

export interface AnswerInput {
  outcome: string
  answered_on: string
  /** Only for a rejection. */
  reason: string
}
