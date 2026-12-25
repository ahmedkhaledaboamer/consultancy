import type { FirmProfile } from '@/features/billing/types'
import type { IsoDate, IsoDateTime, LocalizedText, Money, Person } from '@/lib/types'

export const ACCOUNT_TYPES = ['asset', 'liability', 'equity', 'revenue', 'expense'] as const
export type AccountType = (typeof ACCOUNT_TYPES)[number]

/** What an automatic entry was made from. "manual" entries are typed by a person. */
export const ENTRY_SOURCES = [
  'manual', 'invoice', 'payment', 'credit_note', 'client_expense', 'office_expense', 'client_funds', 'advocate_payment', 'payroll',
] as const
export type EntrySource = (typeof ENTRY_SOURCES)[number]

export const ENTRY_STATUSES = ['draft', 'posted', 'reversed'] as const
export type EntryStatus = (typeof ENTRY_STATUSES)[number]

export interface AccountRef {
  id: string
  code: string
  name: LocalizedText
}

export interface Account extends AccountRef {
  type: AccountType
  parent_id: string | null
  /** 0 for the five main headings. */
  depth: number
  group: boolean
  active: boolean
  system: boolean
  /** Changed only by its own module, never by a manual entry. */
  control: boolean
  client_money: boolean
  /** On the normal side of the account, up to today. Headings add up what is below them. */
  balance: Money
  /** Where the account may be chosen: a manual entry, the kind of an office expense, or what paid for one. */
  uses: ('entry' | 'expense' | 'payment')[]
  can: { edit: boolean; deactivate: boolean; activate: boolean; remove: boolean }
}

export interface AccountInput {
  code: string
  name_en: string
  name_ar: string
  /** Empty for a change: an account stays under its heading. */
  parent_id: string
  group: boolean
}

export interface LedgerRow {
  id: string
  entry_id: string
  date: IsoDate
  description: LocalizedText
  debit: Money | null
  credit: Money | null
  balance: Money
}

export interface AccountLedger {
  account: Account
  from: IsoDate
  to: IsoDate
  opening: Money
  debit: Money
  credit: Money
  closing: Money
  rows: LedgerRow[]
}

export interface JournalLine {
  account: AccountRef
  debit: Money | null
  credit: Money | null
  note: LocalizedText
}

export interface JournalEntryItem {
  id: string
  date: IsoDate
  description: LocalizedText
  reference: string
  source: EntrySource
  status: EntryStatus
  total: Money
}

export interface JournalEntry extends JournalEntryItem {
  lines: JournalLine[]
  total_debit: Money
  total_credit: Money
  difference: Money
  /** The document behind an automatic entry, for people who may open it. */
  source_url: string | null
  reverses: string | null
  reversed_by: string | null
  created_by: Person | null
  created_at: IsoDateTime | null
  posted_by: Person | null
  posted_at: IsoDateTime | null
  can: { edit: boolean; post: boolean; remove: boolean; reverse: boolean }
}

export interface EntryLineInput {
  account_id: string
  debit: string
  credit: string
  note: string
}

export interface EntryInput {
  date: string
  description: string
  reference: string
  lines: EntryLineInput[]
}

export interface EntryPreview {
  total_debit: Money
  total_credit: Money
  difference: Money
  balanced: boolean
}

export interface AccountingFilters {
  search?: string
  status?: string
  source?: string
  account?: string
  from?: string
  to?: string
  sort?: string
  page?: number
  per_page?: number
}

export interface StoredFile {
  file_name: string
  size: number
}

export const SUPPLIER_INVOICE_STATUSES = ['open', 'paid', 'refused'] as const

/** An invoice of a supplier. Once it is paid it becomes an office expense. */
export interface SupplierInvoice {
  id: string
  supplier: string
  /** Null for a supplier who is not registered for VAT. */
  trn: string | null
  /** The supplier's own number. */
  number: string
  issued_on: IsoDate
  due_on: IsoDate | null
  overdue: boolean
  net: Money
  tax_category: string
  /** "5.00", for the date of the invoice. */
  tax_rate: string
  vat: Money
  /** The same amount, when somebody typed it because the supplier rounded in another way. */
  vat_typed: Money | null
  total: Money
  file: StoredFile | null
  status: (typeof SUPPLIER_INVOICE_STATUSES)[number]
  /** The office expense it became. */
  expense_id: string | null
  refused: { reason: LocalizedText; by: Person; at: IsoDateTime } | null
  received_by: Person
  can: { edit: boolean; pay: boolean; refuse: boolean }
}

export interface SupplierInvoiceInput {
  supplier: string
  trn: string
  number: string
  issued_on: string
  due_on: string
  net: string
  tax_category: string
  /** Empty when it is exactly the rate on the net amount. */
  vat: string
  /** Null keeps the file that is there. */
  file: File | null
}

export interface SupplierPaymentInput {
  date: string
  description: string
  account_id: string
  paid_from: string
  reference: string
}

export interface OfficeExpense {
  id: string
  date: IsoDate
  payee: string
  description: LocalizedText
  account: AccountRef
  paid_from: AccountRef
  reference: string
  net: Money
  tax_category: string
  /** "5.00" */
  tax_rate: string
  vat: Money
  total: Money
  receipt: StoredFile | null
  recorded_by: Person
  entry_id: string
  reversed: { reason: LocalizedText; date: IsoDate; by: Person; entry_id: string } | null
  can_reverse: boolean
  /** Set when it was made from an invoice of the supplier. */
  supplier_invoice: { id: string; number: string } | null
}

export interface OfficeExpenseInput {
  date: string
  payee: string
  description: string
  account_id: string
  paid_from: string
  reference: string
  net: string
  tax_category: string
  receipt: File | null
}

export interface Period {
  /** `YYYY-MM` */
  month: string
  closed: boolean
  entries: number
  /** Drafts dated in this month. They must be posted or deleted first. */
  drafts: number
  can: { close: boolean; reopen: boolean }
}

export interface PeriodEvent {
  id: string
  month: string
  action: 'closed' | 'reopened'
  reason: LocalizedText | null
  by: Person
  at: IsoDateTime
}

export interface PeriodOverview {
  closed_through: string | null
  /** The first day that can still be posted to. */
  open_from: IsoDate | null
  periods: Period[]
  history: PeriodEvent[]
}

export const REPORTS = ['trial-balance', 'profit-loss', 'balance-sheet', 'vat', 'reconciliation'] as const
export type ReportName = (typeof REPORTS)[number]

export type Side = 'debit' | 'credit'

interface ReportBase {
  from: IsoDate
  to: IsoDate
  firm: FirmProfile
  prepared_at: IsoDateTime
}

export interface ReportLine {
  account: AccountRef
  amount: Money
}

export interface TrialBalance extends ReportBase {
  rows: { account: AccountRef; type: AccountType; client_money: boolean; opening: Money; opening_side: Side; debit: Money; credit: Money; closing: Money; closing_side: Side }[]
  /** Balances at the end of the period, split over the two sides. */
  total_debit: Money
  total_credit: Money
  movement_debit: Money
  movement_credit: Money
  balanced: boolean
}

export interface ProfitLoss extends ReportBase {
  revenue: ReportLine[]
  total_revenue: Money
  expenses: ReportLine[]
  total_expenses: Money
  profit: Money
}

export interface BalanceSheet extends ReportBase {
  assets: ReportLine[]
  total_assets: Money
  liabilities: ReportLine[]
  total_liabilities: Money
  equity: ReportLine[]
  /** Worked out: profit of earlier calendar years, and of this one up to the date. */
  earlier_profit: Money
  year_profit: Money
  total_equity: Money
  total_liabilities_equity: Money
  /** Money of the clients, on both sides, and in none of the totals above. */
  client_money: { bank: ReportLine[]; owed: ReportLine[]; total_bank: Money; total_owed: Money; matches: boolean }
  balanced: boolean
}

export interface VatRow {
  category: string
  name: LocalizedText
  rate: string
  net: Money
  vat: Money
}

export interface VatSummary extends ReportBase {
  output: VatRow[]
  output_net: Money
  output_vat: Money
  input: VatRow[]
  input_net: Money
  input_vat: Money
  /** Output less input. Negative when more VAT was paid than charged. */
  net_vat: Money
}

export const CHECKS = ['receivable', 'client_owed', 'client_bank', 'revenue', 'output_vat', 'input_vat', 'balanced'] as const
export interface Reconciliation extends ReportBase {
  checks: { key: (typeof CHECKS)[number]; ledger: Money; module: Money; difference: Money; matches: boolean }[]
}

export interface ReportData {
  'trial-balance': TrialBalance
  'profit-loss': ProfitLoss
  'balance-sheet': BalanceSheet
  vat: VatSummary
  reconciliation: Reconciliation
}
