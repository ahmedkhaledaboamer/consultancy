import type {
  CreditKind, DiscountType, FirmProfile, LineKind, PaymentMeans, PaymentMethod, TaxCategory,
} from '@/features/billing/types'
import type { DocumentCategory, StoredDocumentStatus } from '@/features/documents/types'
import type { Exemption } from '@/features/einvoicing/types'
import type { MovementStatus, MovementType } from '@/features/funds/types'
import type { TaskPriority, TaskStatus } from '@/features/tasks/types'
import type { TimeStatus } from '@/features/time/types'
import type { Emirate } from '@/lib/countries'
import type { LocalizedText } from '@/lib/types'
import type { DbAddress } from './types'

// Tables of the documents, tasks, time, billing and client funds modules.

type Fils = number

/** What a record was made from, such as { type: 'hearing', id: 'HRG-001' }. */
export interface Origin {
  type: string
  id: string
}

export interface DbFolder {
  id: string
  client_id: string
  matter_id: string | null
  name: LocalizedText
}

export interface DbDocumentVersion {
  number: number
  file_name: string
  mime: string
  size: number
  /** Where the bytes are. Null for demo files, which are drawn when somebody opens them. */
  key: string | null
  note: LocalizedText
  restored_from: number | null
  by: string
  at: string
}

export interface DbDocument {
  id: string
  title: LocalizedText
  client_id: string
  matter_id: string | null
  folder_id: string | null
  category: DocumentCategory
  status: StoredDocumentStatus
  confidential: boolean
  shared: { by: string; at: string } | null
  archived: { reason: LocalizedText; by: string; at: string } | null
  contract: {
    parties: LocalizedText
    starts_on: string
    ends_on: string | null
    renewal_notice_days: number | null
    value: Fils | null
  } | null
  versions: DbDocumentVersion[]
  /** Paragraphs of a document made from a template, or the text of a demo file. */
  body: string[] | null
  origin: Origin | null
  created_by: string
  created_at: string
}

export interface DbUpload {
  id: string
  user_id: string
  file_name: string
  mime: string
  size: number
  received: number
}

export interface DbTask {
  id: string
  title: LocalizedText
  description: LocalizedText
  matter_id: string
  assignee_id: string
  priority: TaskPriority
  due_on: string | null
  status: TaskStatus
  checklist: { id: string; text: LocalizedText; done: boolean }[]
  comments: { id: string; text: LocalizedText; by: string; at: string }[]
  document_ids: string[]
  origin: Origin | null
  created_by: string
  created_at: string
  completed_at: string | null
}

export interface DbTimer {
  id: string
  user_id: string
  matter_id: string
  task_id: string | null
  description: LocalizedText
  billable: boolean
  started_at: string
}

export interface DbTimeEntry {
  id: string
  matter_id: string
  lawyer_id: string
  task_id: string | null
  worked_on: string
  minutes: number
  hourly_rate: Fils
  description: LocalizedText
  billable: boolean
  status: TimeStatus
  rejection: { reason: LocalizedText; by: string; at: string } | null
}

export interface DbExpense {
  id: string
  matter_id: string
  spent_on: string
  description: LocalizedText
  amount: Fils
  tax_category: string
  created_by: string
}

export interface DbLine {
  id: string
  kind: LineKind
  source_id: string | null
  description: LocalizedText
  quantity: string
  unit_price: Fils
  discount_type: DiscountType
  discount_value: string
  discount: Fils
  tax_category: string
  /** Hundredths of a percent, kept with the line so a later change of rate leaves it alone. */
  tax_rate: number
  net: Fils
  vat: Fils
}

export interface DbPayment {
  id: string
  paid_on: string
  amount: Fils
  method: PaymentMethod
  reference: string
  by: string
  movement_id: string | null
}

/** `address` is the building, office and street only. */
export interface DbFirm extends FirmProfile {
  city: LocalizedText
  emirate: Emirate
}

/** The client as an issued paper shows them. */
export interface DbBuyer extends DbAddress {
  name: LocalizedText
  trn: string | null
  participant_id: string | null
  in_business: boolean
  free_zone: boolean
}

export interface DbEInvoice {
  /** Why no e-invoice is needed. Decided on the day of issue. */
  exempt: Exemption | null
  /** Oldest first. A rejected one is followed by the next try. */
  attempts: DbEInvoiceAttempt[]
}

export interface DbEInvoiceAttempt {
  /** Who it was sent through, and the number of the firm there. The settings can change later. */
  provider: string
  participant_id: string
  sent_on: string
  /** The number the provider gave it. */
  reference: string
  by: string
  at: string
  answer: { outcome: 'accepted' | 'rejected'; on: string; reason: LocalizedText | null; by: string; at: string } | null
}

export interface DbInvoice {
  id: string
  matter_id: string
  /** The planned date while it is a draft. */
  issued_on: string
  due_on: string
  supply_date: string
  terms_days: number
  draft: boolean
  cancelled: { reason: LocalizedText; by: string; at: string } | null
  net: Fils
  vat: Fils
  total: Fils
  lines: DbLine[]
  notes: LocalizedText
  quotation_id: string | null
  /** How the client is asked to pay. */
  payment_means: PaymentMeans
  payments: DbPayment[]
  /** Null while it is a draft. */
  e_invoice: DbEInvoice | null
  created_by: string
  created_at: string
  issued_by: string | null
  /** Both sides as they were on the day of issue, or when the e-invoice was last sent. */
  firm?: DbFirm
  buyer?: DbBuyer
  log: { text: LocalizedText; by: string; at: string }[]
}

export interface DbCreditNote {
  id: string
  invoice_id: string
  issued_on: string
  kind: CreditKind
  occurred_on: string
  reason: LocalizedText
  lines: DbLine[]
  net: Fils
  vat: Fils
  total: Fils
  e_invoice: DbEInvoice
  by: string
  firm?: DbFirm
  buyer?: DbBuyer
}

export interface DbQuotation {
  id: string
  matter_id: string
  title: LocalizedText
  created_on: string
  valid_until: string
  status: 'draft' | 'sent' | 'accepted' | 'declined' | 'converted'
  lines: DbLine[]
  net: Fils
  vat: Fils
  total: Fils
  notes: LocalizedText
  invoice_id: string | null
  created_by: string
  sent_at: string | null
  accepted_at: string | null
}

export interface DbFundMovement {
  id: string
  client_id: string
  matter_id: string
  type: MovementType
  direction: 'in' | 'out'
  amount: Fils
  date: string
  reason: LocalizedText
  reference: string
  invoice_id: string | null
  status: MovementStatus
  requested_by: string
  requested_at: string
  decided_by: string | null
  decided_at: string | null
  rejection: LocalizedText | null
  reverses: string | null
}

export interface WorkTables {
  firm: DbFirm
  eInvoicing: {
    /** The accredited service provider the firm has appointed. */
    provider: string
    participant_id: string
    /** Papers issued before this day need no e-invoice. Null while no day is decided. */
    starts_on: string | null
    send_within_days: number
  }
  taxCategories: TaxCategory[]
  folders: DbFolder[]
  documents: DbDocument[]
  uploads: DbUpload[]
  tasks: DbTask[]
  timers: DbTimer[]
  timeEntries: DbTimeEntry[]
  expenses: DbExpense[]
  invoices: DbInvoice[]
  creditNotes: DbCreditNote[]
  quotations: DbQuotation[]
  fundMovements: DbFundMovement[]
  /** Answers already given to a request with this key, so sending it twice changes nothing. */
  idempotency: Record<string, { status: number; body: unknown }>
}
