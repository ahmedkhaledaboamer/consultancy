import {
  LEAVE_TYPES, type Employee, type EmployeeDocument, type EmployeeDocumentType, type EmployeeItem, type ExpiryState, type LeaveBalance,
  type LeaveRequest, type LeaveType, type LeaveTypeCode, type Payroll, type PayrollItem, type PayrollLine, type Payslip, type Department,
} from '@/features/hr/types'
import type { LocalizedText, Person } from '@/lib/types'
import { person } from './access'
import { db } from './db'
import { addDays, daysBetween, today } from './db/clock'
import { sum, toMoney } from './db/money'
import type { DbUser } from './db/types'
import type { DbAdjustment, DbEmployee, DbEmployeeDocument, DbLeave, DbPayroll, DbPayrollLine } from './db/types-office'
import { can } from './http'
import { toFirm } from './parties'
import { lastDay } from './periods'

// Employees, leave and payroll. A salary leaves this file only through toSalary, toPayroll and toPayslip.

export const findEmployee = (id: unknown) => db.employees.find((e) => e.id === id)
export const employeeOf = (user: DbUser) => db.employees.find((e) => e.user_id === user.id)
const accountOf = (e: DbEmployee) => db.users.find((u) => u.id === e.user_id)

/** Somebody with an account has one name everywhere. */
export const nameOf = (e: DbEmployee): LocalizedText => accountOf(e)?.name ?? e.name
export const toPerson = (e: DbEmployee): Person => ({ id: e.id, name: nameOf(e) })
export const hasLeft = (e: DbEmployee, on = today()) => e.left_on !== null && e.left_on < on
export const isOnLeave = (e: DbEmployee) =>
  db.leave.some((l) => l.employee_id === e.id && l.status === 'approved' && l.from <= today() && l.to >= today())

// ---------------------------------------------------------------------------------------------
// Papers that expire

/** Days before the end of a paper on which it counts as expiring. */
export const WARNING_DAYS = 60

export const DOCUMENT_NAMES: Record<EmployeeDocumentType, LocalizedText> = {
  passport: { en: 'Passport', ar: 'جواز السفر' }, visa: { en: 'Residence visa', ar: 'تأشيرة الإقامة' }, emirates_id: { en: 'Emirates ID', ar: 'الهوية الإماراتية' },
  work_permit: { en: 'Work permit', ar: 'تصريح العمل' }, professional_licence: { en: 'Professional licence', ar: 'الترخيص المهني' },
  medical_insurance: { en: 'Medical insurance', ar: 'التأمين الصحي' }, employment_contract: { en: 'Employment contract', ar: 'عقد العمل' },
  other: { en: 'Other document', ar: 'مستند آخر' },
}

export function expiryOf(d: DbEmployeeDocument): { state: ExpiryState; days_remaining: number } {
  const days = daysBetween(today(), d.expires_on)
  return { state: days < 0 ? 'expired' : days <= WARNING_DAYS ? 'expiring' : 'valid', days_remaining: days }
}

/** The end of a number, for people who only have to tell two papers apart. A short one would be given away by it. */
const masked = (number: string) => (number.length > 6 ? `•••• ${number.slice(-3)}` : '••••')

export function toEmployeeDocument(user: DbUser, d: DbEmployeeDocument): EmployeeDocument {
  const manage = can(user, 'hr.manage')
  return {
    id: d.id, employee: toPerson(findEmployee(d.employee_id)!), type: d.type, number: manage ? d.number : masked(d.number),
    issued_on: d.issued_on, expires_on: d.expires_on, expiry: expiryOf(d), file: manage && d.file ? { file_name: d.file.file_name, size: d.file.size } : null,
    can_edit: manage,
  }
}

// ---------------------------------------------------------------------------------------------
// Employees

export function toEmployeeItem(e: DbEmployee): EmployeeItem {
  const states = db.employeeDocuments.filter((d) => d.employee_id === e.id).map((d) => expiryOf(d).state)
  const count = (state: ExpiryState) => states.filter((s) => s === state).length
  const worst = (['expired', 'expiring', 'valid'] as const).find((state) => count(state) > 0)
  return {
    id: e.id, name: nameOf(e), title: accountOf(e)?.title ?? e.title, department: e.department as Department, joined_on: e.joined_on, left_on: e.left_on,
    status: hasLeft(e) ? 'left' : 'active', on_leave: isOnLeave(e), documents: worst ? { state: worst, count: count(worst) } : null,
  }
}

export function toEmployee(user: DbUser, e: DbEmployee): Employee {
  const account = accountOf(e)
  const manage = can(user, 'hr.manage')
  return {
    ...toEmployeeItem(e),
    email: account?.email ?? e.email, phone: e.phone, nationality: e.nationality, emergency_contact: manage ? e.emergency_contact : null,
    account: account ? { id: account.id, active: !account.disabled } : null,
    account_warning: hasLeft(e) && account !== undefined && !account.disabled,
    can: { edit: manage, see_salary: can(user, 'hr.salaries'), edit_salary: manage && can(user, 'hr.salaries'), see_leave: seesLeaveDetails(user) },
  }
}

// ---------------------------------------------------------------------------------------------
// Leave

/** A sample policy for the demo, not a statement of the law. A specialist sets the real one. */
export const leaveTypes: Record<LeaveTypeCode, LeaveType> = {
  annual: { code: 'annual', name: { en: 'Annual leave', ar: 'إجازة سنوية' }, days_per_year: 22, counts: 'working_days', verified: false },
  sick: { code: 'sick', name: { en: 'Sick leave', ar: 'إجازة مرضية' }, days_per_year: 15, counts: 'calendar_days', verified: false },
  unpaid: { code: 'unpaid', name: { en: 'Unpaid leave', ar: 'إجازة بدون راتب' }, days_per_year: null, counts: 'calendar_days', verified: false },
  compassionate: { code: 'compassionate', name: { en: 'Compassionate leave', ar: 'إجازة ظرف عائلي' }, days_per_year: 5, counts: 'working_days', verified: false },
}

export function countDays(type: LeaveTypeCode, from: string, to: string): number {
  const all = Array.from({ length: daysBetween(from, to) + 1 }, (_, i) => new Date(`${addDays(from, i)}T00:00:00Z`).getUTCDay())
  return leaveTypes[type].counts === 'calendar_days' ? all.length : all.filter((day) => day !== 0 && day !== 6).length
}

export function balanceOf(e: DbEmployee, type: LeaveTypeCode, year: string, except?: string): LeaveBalance {
  const own = db.leave.filter((l) => l.employee_id === e.id && l.type === type && l.from.startsWith(year) && l.id !== except)
  const days = (status: DbLeave['status']) => sum(own.filter((l) => l.status === status).map((l) => l.days))
  const [taken, pending] = [days('approved'), days('pending')]
  const allowance = leaveTypes[type].days_per_year
  return { type: leaveTypes[type], taken, pending, remaining: allowance === null ? null : allowance - taken - pending }
}
export const balancesOf = (e: DbEmployee, year = today().slice(0, 4)) => LEAVE_TYPES.map((type) => balanceOf(e, type, year))

/** Why somebody is away can be medical, so it is for HR, the approvers and the person. */
export const seesLeaveDetails = (user: DbUser) => can(user, 'hr.manage') || can(user, 'leave.approve')

export const OWN_LEAVE: LocalizedText = {
  en: 'Nobody decides about their own leave, or about a request they made for somebody else.',
  ar: 'لا يبت أحد في إجازته أو في طلب قدّمه نيابة عن غيره.',
}

export function toLeave(user: DbUser, l: DbLeave): LeaveRequest {
  const employee = findEmployee(l.employee_id)!
  const mine = employee.user_id === user.id
  const involved = mine || l.requested_by === user.id
  const details = mine || seesLeaveDetails(user)
  const pending = l.status === 'pending'
  const approver = can(user, 'leave.approve')
  return {
    id: l.id, employee: toPerson(employee), type: details ? l.type : null, from: l.from, to: l.to,
    // Weekends count for some kinds of leave only, so the number of days would give the kind away.
    days: details ? l.days : daysBetween(l.from, l.to) + 1,
    note: details && (l.note.en || l.note.ar) ? l.note : null, status: l.status, requested_by: person(l.requested_by), requested_at: l.requested_at,
    decided_by: l.decided_by ? person(l.decided_by) : null, decided_at: l.decided_at, rejection: details ? l.rejection : null,
    can: {
      approve: pending && approver && !involved,
      withdraw: involved && (pending || (l.status === 'approved' && l.from > today())),
      blocked: pending && approver && involved ? OWN_LEAVE : null,
    },
  }
}

// ---------------------------------------------------------------------------------------------
// Payroll

export const NO_ADJUSTMENT: DbAdjustment = { addition: 0, addition_note: '', deduction: 0, deduction_note: '' }

/** The salary that applies in a month. */
export const salaryIn = (e: DbEmployee, month: string) => e.salaries.findLast((s) => s.effective_from <= `${month}-01`) ??
  // Somebody who joined during their first month starts with their first salary.
  e.salaries.find((s) => s.effective_from.slice(0, 7) <= month)

/** A draft follows the salaries of today. Once submitted, the lines are fixed. */
export function linesOf(p: DbPayroll): DbPayrollLine[] {
  if (p.status !== 'draft') return p.lines
  return db.employees
    .filter((e) => e.joined_on <= lastDay(p.month) && !hasLeft(e, `${p.month}-01`))
    .flatMap((e) => {
      const salary = salaryIn(e, p.month)
      if (!salary) return []
      const { basic, housing, transport, other } = salary
      return [{ employee_id: e.id, basic, housing, transport, other, ...(p.adjustments[e.id] ?? NO_ADJUSTMENT) }]
    })
}

export const grossOf = (l: DbPayrollLine) => l.basic + l.housing + l.transport + l.other + l.addition

const toLine = (l: DbPayrollLine): PayrollLine => ({
  employee: toPerson(findEmployee(l.employee_id)!), basic: toMoney(l.basic), housing: toMoney(l.housing), transport: toMoney(l.transport), other: toMoney(l.other),
  addition: toMoney(l.addition), addition_note: l.addition_note, deduction: toMoney(l.deduction), deduction_note: l.deduction_note,
  gross: toMoney(grossOf(l)), net: toMoney(grossOf(l) - l.deduction),
})

export function toPayrollItem(p: DbPayroll): PayrollItem {
  const lines = linesOf(p)
  const [gross, deductions] = [sum(lines.map(grossOf)), sum(lines.map((l) => l.deduction))]
  return {
    id: p.id, month: p.month, status: p.status, employees: lines.length, gross: toMoney(gross), deductions: toMoney(deductions), net: toMoney(gross - deductions),
  }
}

export const OWN_PAYROLL: LocalizedText = {
  en: 'You prepared this payroll, so another authorised person must approve it.', ar: 'أنت من أعدّ هذه الرواتب، لذا يجب أن يعتمدها شخص مخوّل آخر.',
}

export function toPayroll(user: DbUser, p: DbPayroll): Payroll {
  const manage = can(user, 'payroll.manage')
  const approver = can(user, 'payroll.approve')
  const own = p.prepared_by.includes(user.id)
  const waiting = p.status === 'submitted'
  return {
    ...toPayrollItem(p),
    lines: linesOf(p).map(toLine),
    prepared_by: p.prepared_by.map(person),
    created_at: p.created_at,
    submitted_at: p.submitted_at,
    approved: p.approved && { ...p.approved, by: person(p.approved.by) },
    returned: p.returned && { ...p.returned, by: person(p.returned.by) },
    paid: p.paid && { ...p.paid, by: person(p.paid.by) },
    can: {
      edit: manage && p.status === 'draft', submit: manage && p.status === 'draft', approve: waiting && approver && !own, pay: manage && p.status === 'approved',
      blocked: waiting && approver && own ? OWN_PAYROLL : null,
    },
  }
}

export const isFinal = (p: DbPayroll) => p.status === 'approved' || p.status === 'paid'

/** Null until the payroll is approved: a draft is nobody's payslip. */
export function toPayslip(p: DbPayroll, employeeId: string): Payslip | null {
  const line = isFinal(p) ? p.lines.find((l) => l.employee_id === employeeId) : undefined
  if (!line) return null
  const e = findEmployee(employeeId)!
  return { ...toLine(line), id: p.id, month: p.month, title: accountOf(e)?.title ?? e.title, joined_on: e.joined_on, paid_on: p.paid?.on ?? null, firm: toFirm(db.firm) }
}
