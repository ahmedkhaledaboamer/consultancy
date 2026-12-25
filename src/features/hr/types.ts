import type { FirmProfile } from '@/features/billing/types'
import type { IsoDate, IsoDateTime, LocalizedText, Money, Person } from '@/lib/types'

export const DEPARTMENTS = ['legal', 'finance', 'hr', 'operations'] as const
export type Department = (typeof DEPARTMENTS)[number]

export const EMPLOYEE_DOCUMENT_TYPES = [
  'passport', 'visa', 'emirates_id', 'work_permit', 'professional_licence', 'medical_insurance', 'employment_contract', 'other',
] as const
export type EmployeeDocumentType = (typeof EMPLOYEE_DOCUMENT_TYPES)[number]

export const EXPIRY_STATES = ['expired', 'expiring', 'valid'] as const
export type ExpiryState = (typeof EXPIRY_STATES)[number]

export const LEAVE_TYPES = ['annual', 'sick', 'unpaid', 'compassionate'] as const
export type LeaveTypeCode = (typeof LEAVE_TYPES)[number]
export const LEAVE_STATUSES = ['pending', 'approved', 'rejected', 'withdrawn'] as const
export type LeaveStatus = (typeof LEAVE_STATUSES)[number]

export const PAYROLL_STATUSES = ['draft', 'submitted', 'approved', 'paid'] as const
export type PayrollStatus = (typeof PAYROLL_STATUSES)[number]

export interface HrFilters {
  search?: string
  department?: string
  status?: string
  type?: string
  state?: string
  employee?: string
  sort?: string
  page?: number
  per_page?: number
}

export interface HrSummary {
  employees: number
  on_leave_today: number
  documents_expired: number
  documents_expiring: number
  leave_pending: number
}

export interface EmployeeItem {
  id: string
  name: LocalizedText
  title: LocalizedText
  department: Department
  joined_on: IsoDate
  left_on: IsoDate | null
  status: 'active' | 'left'
  on_leave: boolean
  /** The most urgent paper, worked out by the API. */
  documents: { state: ExpiryState; count: number } | null
}

export interface Employee extends EmployeeItem {
  email: string
  phone: string
  nationality: string
  emergency_contact: string | null
  /** The account this person signs in with. */
  account: { id: string; active: boolean } | null
  /** The account is still open although the person has left. */
  account_warning: boolean
  can: { edit: boolean; see_salary: boolean; edit_salary: boolean; see_leave: boolean }
}

export interface EmployeeInput {
  user_id: string
  name_en: string
  name_ar: string
  title_en: string
  title_ar: string
  email: string
  department: string
  nationality: string
  phone: string
  joined_on: string
  left_on: string
  emergency_contact: string
}

export interface EmployeeDocument {
  id: string
  employee: Person
  type: EmployeeDocumentType
  /** Only the last characters for people who do not manage HR. */
  number: string
  issued_on: IsoDate | null
  expires_on: IsoDate
  expiry: { state: ExpiryState; days_remaining: number }
  file: { file_name: string; size: number } | null
  can_edit: boolean
}

export interface EmployeeDocumentInput {
  type: string
  number: string
  issued_on: string
  expires_on: string
  file: File | null
}

export interface SalaryRecord {
  basic: Money
  housing: Money
  transport: Money
  other: Money
  total: Money
  effective_from: IsoDate
  recorded_by: Person
}

export interface Salary {
  current: SalaryRecord | null
  history: SalaryRecord[]
}

export interface SalaryInput {
  basic: string
  housing: string
  transport: string
  other: string
  effective_from: string
}

/** Sample policy of the demo. The numbers are not legal advice. */
export interface LeaveType {
  code: LeaveTypeCode
  name: LocalizedText
  /** Null when the type has no yearly limit. */
  days_per_year: number | null
  counts: 'working_days' | 'calendar_days'
  verified: boolean
}

export interface LeaveBalance {
  type: LeaveType
  taken: number
  pending: number
  remaining: number | null
}

export interface LeaveRequest {
  id: string
  employee: Person
  /** Null for people who may see that somebody is away, but not why. */
  type: LeaveTypeCode | null
  from: IsoDate
  to: IsoDate
  days: number
  note: LocalizedText | null
  status: LeaveStatus
  requested_by: Person
  requested_at: IsoDateTime
  decided_by: Person | null
  decided_at: IsoDateTime | null
  rejection: LocalizedText | null
  can: { approve: boolean; withdraw: boolean; blocked: LocalizedText | null }
}

export interface LeaveInput {
  type: string
  from: string
  to: string
  note: string
}

export interface LeavePreview {
  days: number
  remaining_after: number | null
}

export interface MyLeave {
  /** False when nobody has made an employee record for this account yet. */
  registered: boolean
  year: string
  balances: LeaveBalance[]
  requests: LeaveRequest[]
}

export interface PayrollItem {
  id: string
  /** `YYYY-MM` */
  month: string
  status: PayrollStatus
  employees: number
  gross: Money
  deductions: Money
  net: Money
}

export interface PayrollLine {
  employee: Person
  basic: Money
  housing: Money
  transport: Money
  other: Money
  addition: Money
  addition_note: string
  deduction: Money
  deduction_note: string
  gross: Money
  net: Money
}

export interface Payroll extends PayrollItem {
  lines: PayrollLine[]
  prepared_by: Person[]
  created_at: IsoDateTime
  submitted_at: IsoDateTime | null
  approved: { by: Person; at: IsoDateTime } | null
  returned: { reason: LocalizedText; by: Person; at: IsoDateTime } | null
  paid: { on: IsoDate; reference: string; by: Person } | null
  can: { edit: boolean; submit: boolean; approve: boolean; pay: boolean; blocked: LocalizedText | null }
}

export interface AdjustmentInput {
  addition: string
  addition_note: string
  deduction: string
  deduction_note: string
}

export interface PayslipItem {
  /** The payroll it belongs to. */
  id: string
  month: string
  net: Money
  paid_on: IsoDate | null
}

export interface Payslip extends PayrollLine {
  id: string
  month: string
  title: LocalizedText
  joined_on: IsoDate
  paid_on: IsoDate | null
  firm: FirmProfile
}
