import type { EmployeeDocumentType, LeaveTypeCode } from '@/features/hr/types'
import type { LocalizedText } from '@/lib/types'
import { addDays, toWorkday } from './clock'
import { monthsBack } from './seed-accounting'
import type { DbEmployee, DbEmployeeDocument, DbLeave, DbPayroll, OfficeTables } from './types-office'

// Every person, number and salary below is fictional.

const t = (en: string, ar: string): LocalizedText => ({ en, ar })
const NONE = t('', '')
const pad = (n: number, size = 3) => String(n).padStart(size, '0')
const [PARTNER, HR] = ['usr_002', 'usr_005'] as const

// user account, department, nationality, days since joining, basic, housing, transport, other in AED
const STAFF: [string | null, string, string, number, number, number, number, number][] = [
  ['usr_001', 'operations', 'AE', 1500, 4500, 1700, 500, 0],
  ['usr_002', 'legal', 'AE', 2900, 9000, 4200, 900, 400],
  ['usr_003', 'legal', 'LB', 1750, 6000, 2600, 700, 0],
  ['usr_004', 'finance', 'IN', 1300, 4400, 1800, 500, 0],
  ['usr_005', 'hr', 'AE', 1100, 3900, 1500, 500, 0],
  ['usr_007', 'legal', 'GB', 820, 4000, 1700, 500, 0],
  ['usr_008', 'legal', 'EG', 640, 3800, 1600, 500, 0],
  [null, 'operations', 'PH', 500, 1500, 700, 300, 0],
]
const WITHOUT_ACCOUNT = { name: t('Grace Villareal', 'غريس فيلاريال'), title: t('Office Assistant', 'مساعدة إدارية'), email: 'reception@epixaura.example' }

// employee number, type, days to expiry
const PAPERS: [number, EmployeeDocumentType, number][] = [
  [1, 'passport', 1400], [1, 'emirates_id', 700],
  [2, 'passport', 900], [2, 'emirates_id', 430], [2, 'professional_licence', 210],
  [3, 'passport', 610], [3, 'visa', 38], [3, 'emirates_id', 38], [3, 'professional_licence', 160], [3, 'medical_insurance', 120],
  [4, 'passport', 1020], [4, 'visa', 330], [4, 'emirates_id', 330], [4, 'work_permit', 330],
  [5, 'passport', 1500], [5, 'emirates_id', 520],
  [6, 'passport', 54], [6, 'visa', 280], [6, 'emirates_id', 280], [6, 'professional_licence', 12],
  [7, 'passport', 480], [7, 'visa', -6], [7, 'emirates_id', 25], [7, 'medical_insurance', 200],
  [8, 'passport', 700], [8, 'visa', 410], [8, 'emirates_id', 410], [8, 'work_permit', 410],
]
const PREFIX: Record<EmployeeDocumentType, string> = {
  passport: 'X', visa: '201/2024/', emirates_id: '784-0000-', work_permit: 'WP', professional_licence: 'LC', medical_insurance: 'INS', employment_contract: 'EC', other: 'DOC',
}

/** Months with a payroll before the current one. */
const PAID_MONTHS = 12

export function seedHr(now: string): Pick<OfficeTables, 'employees' | 'employeeDocuments' | 'leave' | 'payrolls'> {
  const employees = STAFF.map(([user_id, department, nationality, age, basic, housing, transport, other], i): DbEmployee => ({
    id: `EMP-${pad(i + 1)}`, user_id, department, nationality, ...(user_id ? { name: NONE, title: NONE, email: '' } : WITHOUT_ACCOUNT),
    phone: `+971 50 555 0${pad(210 + i * 3)}`, joined_on: addDays(now, -age), left_on: null, emergency_contact: `+971 50 555 0${pad(610 + i * 7)}`,
    salaries: [{
      basic: basic * 100, housing: housing * 100, transport: transport * 100, other: other * 100,
      effective_from: `${addDays(now, -age).slice(0, 7)}-01`, by: HR, at: `${addDays(now, -age)}T10:00:00+04:00`,
    }],
  }))

  const employeeDocuments = PAPERS.map(([n, type, days], i): DbEmployeeDocument => ({
    id: `EDC-${pad(i + 1)}`, employee_id: `EMP-${pad(n)}`, type, number: `${PREFIX[type]}${String(4_100_237 + i * 90_173)}`,
    issued_on: addDays(now, days - (type === 'passport' ? 1825 : 730)), expires_on: addDays(now, days), file: null,
    updated_by: HR, updated_at: `${addDays(now, -40)}T10:00:00+04:00`,
  }))

  const year = now.slice(0, 4)
  // employee number, type, first day from today, length in calendar days, working days, status
  const leaveRows: [number, LeaveTypeCode, number, number, DbLeave['status']][] = [
    [3, 'annual', -70, 5, 'approved'], [6, 'annual', -40, 3, 'approved'], [4, 'sick', -26, 2, 'approved'],
    [8, 'annual', -1, 4, 'approved'], [7, 'annual', 9, 3, 'pending'], [5, 'annual', 16, 2, 'pending'], [6, 'unpaid', 30, 5, 'rejected'],
  ]
  const leave = leaveRows.map(([n, type, start, length, status], i): DbLeave => {
    const from = toWorkday(addDays(now, start))
    // Only whole weeks are crossed, so the days counted are working days.
    const to = Array.from({ length: length - 1 }).reduce<string>((date) => toWorkday(addDays(date, 1)), from)
    const calendar = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1
    const requested = addDays(now, Math.min(start - 6, -1))
    const user = STAFF[n - 1]![0] ?? HR
    const decided = status === 'approved' || status === 'rejected'
    return {
      id: `LV-${pad(i + 1, 4)}`, employee_id: `EMP-${pad(n)}`, type, from, to, days: type === 'annual' ? length : calendar, note: NONE, status,
      requested_by: user, requested_at: `${requested}T09:20:00+04:00`, decided_by: decided ? (n === 8 ? PARTNER : HR) : null,
      decided_at: decided ? `${requested}T14:00:00+04:00` : null,
      rejection: status === 'rejected' ? t('Two hearings fall in that week', 'توجد جلستان في ذلك الأسبوع') : null,
    }
  }).filter((row) => row.from.slice(0, 4) === row.to.slice(0, 4) || row.from.startsWith(year))

  const payrolls = Array.from({ length: PAID_MONTHS }, (_, i) => PAID_MONTHS - i).map((months, i, all): DbPayroll => {
    const first = monthsBack(now, months)
    const month = first.slice(0, 7)
    const end = addDays(monthsBack(now, months - 1), -1)
    const at = (day: number, time: string) => `${addDays(first, day)}T${time}:00+04:00`
    const last = i === all.length - 1
    return {
      id: `PAY-${month}`, month, status: 'paid', prepared_by: [HR], created_at: at(20, '10:00'), submitted_at: at(21, '10:00'),
      approved: { by: PARTNER, at: at(22, '15:00') }, returned: null, paid: { on: end, reference: `SAL-${month}`, by: HR }, adjustments: {},
      lines: employees.filter((e) => e.joined_on <= end).map((e) => {
        const { basic, housing, transport, other } = e.salaries[0]!
        const bonus = last && e.id === 'EMP-006'
        return {
          employee_id: e.id, basic, housing, transport, other, addition: bonus ? 50_000 : 0, addition_note: bonus ? 'Bonus' : '', deduction: 0, deduction_note: '',
        }
      }),
    }
  })
  // This month's payroll waits for its second person.
  payrolls.push({
    id: `PAY-${now.slice(0, 7)}`, month: now.slice(0, 7), status: 'draft', lines: [], adjustments: {}, prepared_by: [HR], created_at: `${now}T07:00:00+04:00`,
    submitted_at: null, approved: null, returned: null, paid: null,
  })
  return { employees, employeeDocuments, leave, payrolls }
}
