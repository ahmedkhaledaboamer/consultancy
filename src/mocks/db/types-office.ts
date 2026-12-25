import type { AccountType } from '@/features/accounting/types'
import type { EmployeeDocumentType, LeaveTypeCode, PayrollStatus } from '@/features/hr/types'
import type { SettingsArea } from '@/features/settings/types'
import type { Permission, Role } from '@/lib/permissions'
import type { LocalizedText } from '@/lib/types'

// Tables of the accounting, HR and settings modules. Money is in whole fils.

type Fils = number

export interface DbAccount {
  id: string
  code: string
  name: LocalizedText
  type: AccountType
  parent_id: string | null
  /** A heading that only adds up the accounts below it. */
  group: boolean
  active: boolean
  /** Used by automatic entries, so it can be renamed but never removed. */
  system: boolean
  /** Changed only by its own module. A manual entry would break the reconciliation. */
  control: boolean
  /** Money held for clients. Reported apart from the money of the firm. */
  client_money: boolean
}

export interface DbJournalLine {
  account_id: string
  debit: Fils
  credit: Fils
  note: LocalizedText
}

/** Entries typed by a person. Entries of invoices, payments and the like are worked out: see ledger.ts. */
export interface DbJournalEntry {
  id: string
  date: string
  description: LocalizedText
  reference: string
  status: 'draft' | 'posted'
  lines: DbJournalLine[]
  /** The entry this one corrects. */
  reverses: string | null
  created_by: string
  created_at: string
  posted_by: string | null
  posted_at: string | null
}

export interface DbFile {
  key: string | null
  file_name: string
  mime: string
  size: number
}

/** A cost of the office itself. Costs paid for a client are in `expenses`. */
export interface DbOfficeExpense {
  id: string
  date: string
  payee: string
  description: LocalizedText
  account_id: string
  paid_from: string
  reference: string
  net: Fils
  tax_category: string
  /** Hundredths of a percent, kept with the expense. */
  tax_rate: number
  vat: Fils
  receipt: DbFile | null
  supplier_invoice_id: string | null
  created_by: string
  created_at: string
  reversed: { reason: LocalizedText; date: string; by: string; at: string } | null
}

/** Whether it was paid follows from the office expense that points to it. */
export interface DbSupplierInvoice {
  id: string
  supplier: string
  trn: string | null
  number: string
  issued_on: string
  due_on: string | null
  net: Fils
  tax_category: string
  tax_rate: number
  /** As printed on the invoice. */
  vat: Fils
  file: DbFile | null
  created_by: string
  created_at: string
  refused: { reason: LocalizedText; by: string; at: string } | null
}

export interface DbPeriodEvent {
  month: string
  action: 'closed' | 'reopened'
  reason: LocalizedText | null
  by: string
  at: string
}

export interface DbSalary {
  basic: Fils
  housing: Fils
  transport: Fils
  other: Fils
  /** First day of the month from which it applies. */
  effective_from: string
  by: string
  at: string
}

export interface DbEmployee {
  id: string
  /** Name, title and work email then come from the user account, so the two never differ. */
  user_id: string | null
  name: LocalizedText
  title: LocalizedText
  email: string
  department: string
  nationality: string
  phone: string
  joined_on: string
  left_on: string | null
  emergency_contact: string
  /** Oldest first. Only for people with hr.salaries. */
  salaries: DbSalary[]
}

export interface DbEmployeeDocument {
  id: string
  employee_id: string
  type: EmployeeDocumentType
  number: string
  issued_on: string | null
  expires_on: string
  file: DbFile | null
  updated_by: string
  updated_at: string
}

export interface DbLeave {
  id: string
  employee_id: string
  type: LeaveTypeCode
  from: string
  to: string
  /** Counted when it was requested, by the rule of its type. */
  days: number
  note: LocalizedText
  status: 'pending' | 'approved' | 'rejected' | 'withdrawn'
  requested_by: string
  requested_at: string
  decided_by: string | null
  decided_at: string | null
  rejection: LocalizedText | null
}

export interface DbAdjustment {
  addition: Fils
  addition_note: string
  deduction: Fils
  deduction_note: string
}

export interface DbPayrollLine extends DbAdjustment {
  employee_id: string
  basic: Fils
  housing: Fils
  transport: Fils
  other: Fils
}

export interface DbPayroll {
  /** PAY-2026-01 */
  id: string
  month: string
  status: PayrollStatus
  /** Empty while it is a draft: then the current salaries are used. */
  lines: DbPayrollLine[]
  adjustments: Record<string, DbAdjustment>
  /** Everybody who created or changed it. None of them may approve it. */
  prepared_by: string[]
  created_at: string
  submitted_at: string | null
  approved: { by: string; at: string } | null
  returned: { reason: LocalizedText; by: string; at: string } | null
  paid: { on: string; reference: string; by: string } | null
}

export interface DbTaxRate {
  id: string
  category: string
  /** Hundredths of a percent. */
  rate: number
  effective_from: string
  by: string | null
}

/** A document template that was edited or added. The untouched ones are in templates.ts. */
export interface DbTemplate {
  id: string
  category: 'contract' | 'correspondence' | 'other'
  language: 'en' | 'ar'
  name: LocalizedText
  description: LocalizedText
  title: string
  paragraphs: string[]
  active: boolean
  updated: { by: string; at: string } | null
}

export interface OfficeTables {
  accounts: DbAccount[]
  journal: DbJournalEntry[]
  officeExpenses: DbOfficeExpense[]
  supplierInvoices: DbSupplierInvoice[]
  /** Months up to and including this one are closed. */
  closedThrough: string | null
  periodEvents: DbPeriodEvent[]
  employees: DbEmployee[]
  employeeDocuments: DbEmployeeDocument[]
  leave: DbLeave[]
  payrolls: DbPayroll[]
  taxRates: DbTaxRate[]
  templates: DbTemplate[]
  /** Roles whose permissions were changed. The others keep the defaults. */
  rolePermissions: Partial<Record<Role, Permission[]>>
  settingsLog: { id: string; area: SettingsArea; text: LocalizedText; by: string; at: string }[]
}
