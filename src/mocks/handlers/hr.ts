import { http, HttpResponse } from 'msw'
import {
  DEPARTMENTS, EMPLOYEE_DOCUMENT_TYPES, EXPIRY_STATES, LEAVE_STATUSES, LEAVE_TYPES, PAYROLL_STATUSES, type HrSummary, type LeavePreview,
  type MyLeave, type PayslipItem, type Salary,
} from '@/features/hr/types'
import type { LocalizedText } from '@/lib/types'
import { person, typed } from '../access'
import { db, persist } from '../db'
import { nowIso, today } from '../db/clock'
import { parseHundredths, toMoney } from '../db/money'
import type { DbUser } from '../db/types'
import type { DbEmployee, DbEmployeeDocument, DbLeave, DbPayroll, DbSalary } from '../db/types-office'
import { readFile } from '../files'
import { can, fail, forbidden, guarded, INVALID, invalid, isOneOf, notFound, paginate, readBody, REQUIRED, text, translate, url } from '../http'
import {
  balanceOf, balancesOf, countDays, employeeOf, expiryOf, findEmployee, grossOf, hasLeft, isFinal, isOnLeave, leaveTypes, linesOf, nameOf, NO_ADJUSTMENT,
  OWN_LEAVE, OWN_PAYROLL, salaryIn, seesLeaveDetails, toEmployee, toEmployeeDocument, toEmployeeItem, toLeave, toPayroll, toPayrollItem, toPayslip, WARNING_DAYS,
} from '../hr'
import { financial } from '../idempotency'
import { nextId } from '../ids'
import { payrollDate } from '../ledger'
import { readUpload } from '../litigation-links'
import { notify } from '../notify'
import { CLOSED_PERIOD, isClosed } from '../periods'
import { normalize } from '../text'
import { FILE_GONE, fileOf, takeUpload } from '../uploads'
import { dateError } from './accounting'
import { reasonError } from './clients'

type Errors = Record<string, LocalizedText>
type Body = Record<string, unknown>
const DATE = /^\d{4}-\d{2}-\d{2}$/
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE = /^\+?[\d\s()-]{7,20}$/

const bad = (errors: Errors) => Object.keys(errors).length > 0
const refuse = (request: Request, en: string, ar: string) => fail(409, translate(request, { en, ar }))
const answer = (data: unknown, status = 200) => {
  persist()
  return HttpResponse.json({ data }, { status })
}
const query = (request: Request) => {
  const params = new URL(request.url).searchParams
  return {
    get: (name: string) => params.get(name) ?? '',
    is: (name: string, value: string) => !params.get(name) || params.get(name) === value,
    search: normalize(params.get('search')?.trim() ?? ''),
  }
}

// ---------------------------------------------------------------------------------------------
// Employees and their papers

function readEmployee(body: Body, existing?: DbEmployee) {
  const errors: Errors = {}
  const userId = existing ? (existing.user_id ?? '') : text(body.user_id)
  const account = db.users.find((u) => u.id === userId)
  if (!existing && userId && (!account || account.role === 'client' || db.employees.some((e) => e.user_id === userId))) {
    errors.user_id = { en: 'This account cannot be linked, or already has an employee record.', ar: 'لا يمكن ربط هذا الحساب، أو له سجل موظف من قبل.' }
  }
  // With an account, the name, title and email are those of the account and change in the settings.
  if (!userId) {
    for (const field of ['name_en', 'name_ar', 'title_en', 'title_ar', 'email']) if (!text(body[field])) errors[field] = REQUIRED
    if (text(body.email) && !EMAIL.test(text(body.email))) errors.email = INVALID
  }
  if (!isOneOf(DEPARTMENTS, body.department)) errors.department = REQUIRED
  if (!/^[A-Z]{2}$/.test(text(body.nationality))) errors.nationality = REQUIRED
  if (!text(body.phone)) errors.phone = REQUIRED
  else if (!PHONE.test(text(body.phone))) errors.phone = INVALID
  const [joined, left] = [text(body.joined_on), text(body.left_on)]
  if (!DATE.test(joined)) errors.joined_on = REQUIRED
  if (left && !DATE.test(left)) errors.left_on = INVALID
  else if (left && left < joined) errors.left_on = { en: 'The last day is before the first.', ar: 'اليوم الأخير قبل اليوم الأول.' }
  return {
    errors,
    values: {
      user_id: userId || null,
      name: userId ? typed('') : { en: text(body.name_en), ar: text(body.name_ar) },
      title: userId ? typed('') : { en: text(body.title_en), ar: text(body.title_ar) },
      email: userId ? '' : text(body.email), department: text(body.department), nationality: text(body.nationality), phone: text(body.phone),
      joined_on: joined, left_on: left || null, emergency_contact: text(body.emergency_contact),
    },
  }
}

async function saveDocument(request: Request, user: DbUser, employee: DbEmployee, existing?: DbEmployeeDocument) {
  const body = await readBody(request)
  const errors: Errors = {}
  if (!isOneOf(EMPLOYEE_DOCUMENT_TYPES, body.type)) errors.type = REQUIRED
  if (!text(body.number)) errors.number = REQUIRED
  const [issued, expires] = [text(body.issued_on), text(body.expires_on)]
  if (issued && !DATE.test(issued)) errors.issued_on = INVALID
  if (!DATE.test(expires)) errors.expires_on = REQUIRED
  else if (issued && expires <= issued) errors.expires_on = { en: 'The end date must be after the issue date.', ar: 'يجب أن يكون تاريخ الانتهاء بعد تاريخ الإصدار.' }
  const { upload, error } = readUpload(user, body.file)
  if (error) errors.file = error
  if (bad(errors)) return invalid(request, errors)
  if (upload) takeUpload(upload)
  const values = {
    type: body.type as DbEmployeeDocument['type'], number: text(body.number), issued_on: issued || null, expires_on: expires,
    file: upload ? fileOf(upload) : (existing?.file ?? null), updated_by: user.id, updated_at: nowIso(),
  }
  const document = existing ?? { id: nextId('EDC-', db.employeeDocuments, 3), employee_id: employee.id, ...values }
  if (existing) Object.assign(existing, values)
  else db.employeeDocuments.push(document)
  return answer(toEmployeeDocument(user, document), existing ? 200 : 201)
}

function toSalary(e: DbEmployee): Salary {
  const rows = e.salaries.map((s) => ({
    basic: toMoney(s.basic), housing: toMoney(s.housing), transport: toMoney(s.transport), other: toMoney(s.other),
    total: toMoney(s.basic + s.housing + s.transport + s.other), effective_from: s.effective_from, recorded_by: person(s.by),
  }))
  const current = salaryIn(e, today().slice(0, 7))
  return { current: current ? rows[e.salaries.indexOf(current)]! : null, history: rows.toReversed() }
}

// ---------------------------------------------------------------------------------------------
// Leave

function readLeave(body: Body, employee: DbEmployee | undefined) {
  const errors: Errors = {}
  const [from, to] = [text(body.from), text(body.to)]
  const type = isOneOf(LEAVE_TYPES, body.type) ? body.type : null
  if (!employee) errors.employee_id = REQUIRED
  if (!type) errors.type = REQUIRED
  if (!DATE.test(from)) errors.from = REQUIRED
  if (!DATE.test(to)) errors.to = REQUIRED
  if (bad(errors)) return { errors, days: 0, remaining: null, values: null }
  let days = 0
  let remaining: number | null = null
  if (to < from) errors.to = { en: 'The last day is before the first.', ar: 'اليوم الأخير قبل اليوم الأول.' }
  else if (from.slice(0, 4) !== to.slice(0, 4)) {
    errors.to = { en: 'Balances are kept for each year. Make one request for each year.', ar: 'تُحسب الأرصدة لكل سنة. قدّم طلبًا مستقلًا لكل سنة.' }
  } else if (from < employee!.joined_on || (employee!.left_on && to > employee!.left_on)) {
    errors.from = { en: 'These days are outside the employment.', ar: 'هذه الأيام خارج مدة العمل.' }
  } else if (db.leave.some((l) => l.employee_id === employee!.id && ['pending', 'approved'].includes(l.status) && l.from <= to && l.to >= from)) {
    errors.from = { en: 'There is already leave on some of these days.', ar: 'توجد إجازة أخرى في بعض هذه الأيام.' }
  } else {
    days = countDays(type!, from, to)
    const left = balanceOf(employee!, type!, from.slice(0, 4)).remaining
    if (days === 0) errors.from = { en: 'There is no working day in this period.', ar: 'لا يوجد يوم عمل في هذه المدة.' }
    else if (left !== null && days > left) {
      errors.to = { en: `This takes ${days} days and ${left} are left.`, ar: `عدد الأيام المطلوبة ${days} والمتبقي ${left}.` }
    }
    remaining = left === null ? null : left - days
  }
  return { errors, days, remaining, values: { type: type!, from, to } }
}

async function requestLeave(request: Request, user: DbUser, body: Body, employee: DbEmployee | undefined) {
  const { errors, days, values } = readLeave(body, employee)
  if (bad(errors) || !values || !employee) return invalid(request, errors)
  const leave: DbLeave = {
    ...values, id: nextId('LV-', db.leave), employee_id: employee.id, days, note: typed(body.note), status: 'pending', requested_by: user.id, requested_at: nowIso(),
    decided_by: null, decided_at: null, rejection: null,
  }
  db.leave.push(leave)
  const name = nameOf(employee)
  // The kind of leave can be medical, so a notification never names it.
  notify(
    { permission: 'leave.approve', url: '/hr?tab=leave', except: user.id },
    { en: 'Leave request submitted', ar: 'طلب إجازة جديد' },
    { en: `${name.en}, ${leave.from} to ${leave.to}`, ar: `${name.ar}، من ${leave.from} إلى ${leave.to}` },
  )
  return answer(toLeave(user, leave), 201)
}

async function previewLeave(request: Request, body: Body, employee: DbEmployee | undefined) {
  const { errors, days, remaining } = readLeave(body, employee)
  if (bad(errors)) return invalid(request, errors)
  const data: LeavePreview = { days, remaining_after: remaining }
  return HttpResponse.json({ data })
}

function withdrawLeave(request: Request, user: DbUser, id: unknown) {
  const leave = db.leave.find((l) => l.id === id)
  if (!leave) return notFound(request)
  if (leave.requested_by !== user.id && findEmployee(leave.employee_id)!.user_id !== user.id) return forbidden(request)
  if (!toLeave(user, leave).can.withdraw) return refuse(request, 'This request can no longer be withdrawn.', 'لم يعد من الممكن سحب هذا الطلب.')
  leave.status = 'withdrawn'
  return answer(toLeave(user, leave))
}

// ---------------------------------------------------------------------------------------------
// Payroll

function withPayroll(
  permission: 'payroll.manage' | 'payroll.approve',
  status: DbPayroll['status'],
  handler: (info: { payroll: DbPayroll; user: DbUser; request: Request; params: Record<string, unknown> }) => Response | Promise<Response>,
) {
  return financial(permission, ({ request, params, user }) => {
    const payroll = db.payrolls.find((p) => p.id === params.id)
    if (!payroll) return notFound(request)
    if (permission === 'payroll.approve' && payroll.prepared_by.includes(user.id)) return fail(403, translate(request, OWN_PAYROLL))
    if (payroll.status !== status) {
      return refuse(request, 'The payroll is not at that stage. Once submitted its amounts are fixed, and once approved it is locked.', 'الرواتب ليست في هذه المرحلة. تثبت المبالغ عند الإرسال، وتُقفل عند الاعتماد.')
    }
    return handler({ payroll, user, request, params })
  })
}

const readMoney = (value: unknown) => (text(value) ? parseHundredths(value) : 0)

export const hrHandlers = [
  http.get(url('/hr/summary'), guarded('hr.view', () => {
    const staff = db.employees.filter((e) => !hasLeft(e))
    const states = db.employeeDocuments.filter((d) => staff.some((e) => e.id === d.employee_id)).map((d) => expiryOf(d).state)
    const data: HrSummary = {
      employees: staff.length, on_leave_today: staff.filter(isOnLeave).length, documents_expired: states.filter((s) => s === 'expired').length,
      documents_expiring: states.filter((s) => s === 'expiring').length, leave_pending: db.leave.filter((l) => l.status === 'pending').length,
    }
    return HttpResponse.json({ data })
  })),

  http.get(url('/hr/employees'), guarded('hr.view', ({ request }) => {
    const { is, search } = query(request)
    const rows = db.employees.map(toEmployeeItem)
      .filter((e) => is('department', e.department) && is('status', e.status))
      .filter((e) => normalize([e.id, e.name.en, e.name.ar, e.title.en, e.title.ar].join(' ')).includes(search))
    return HttpResponse.json(paginate(request, rows, {
      name: (e) => translate(request, e.name), joined_on: (e) => e.joined_on, department: (e) => DEPARTMENTS.indexOf(e.department),
      documents: (e) => (e.documents ? EXPIRY_STATES.indexOf(e.documents.state) : 9),
    }, 'name'))
  })),

  // Accounts of staff that have no employee record yet.
  http.get(url('/hr/employees/linkable'), guarded('hr.manage', () =>
    HttpResponse.json({
      data: db.users.filter((u) => u.role !== 'client' && !u.disabled && !db.employees.some((e) => e.user_id === u.id))
        .map((u) => ({ id: u.id, name: u.name })),
    }),
  )),

  http.post(url('/hr/employees'), guarded('hr.manage', async ({ request, user }) => {
    const { errors, values } = readEmployee(await readBody(request))
    if (bad(errors)) return invalid(request, errors)
    const employee: DbEmployee = { ...values, id: nextId('EMP-', db.employees, 3), salaries: [] }
    db.employees.push(employee)
    return answer(toEmployee(user, employee), 201)
  })),

  http.get(url('/hr/employees/:id'), guarded('hr.view', ({ request, params, user }) => {
    const employee = findEmployee(params.id)
    return employee ? HttpResponse.json({ data: toEmployee(user, employee) }) : notFound(request)
  })),

  http.put(url('/hr/employees/:id'), guarded('hr.manage', async ({ request, params, user }) => {
    const employee = findEmployee(params.id)
    if (!employee) return notFound(request)
    const { errors, values } = readEmployee(await readBody(request), employee)
    if (bad(errors)) return invalid(request, errors)
    Object.assign(employee, values)
    return answer(toEmployee(user, employee))
  })),

  http.get(url('/hr/employees/:id/salary'), guarded('hr.salaries', ({ request, params }) => {
    const employee = findEmployee(params.id)
    return employee ? HttpResponse.json({ data: toSalary(employee) }) : notFound(request)
  })),

  // A salary is never overwritten once a payroll used it. A change starts with a month that is still open.
  http.post(url('/hr/employees/:id/salary'), guarded('hr.manage', async ({ request, params, user }) => {
    if (!can(user, 'hr.salaries')) return forbidden(request)
    const employee = findEmployee(params.id)
    if (!employee) return notFound(request)
    const body = await readBody(request)
    const errors: Errors = {}
    const amounts = (['basic', 'housing', 'transport', 'other'] as const).map((key) => {
      const value = readMoney(body[key])
      if (value === null || (key === 'basic' && !value)) errors[key] = key === 'basic' && !text(body[key]) ? REQUIRED : INVALID
      return value ?? 0
    }) as [number, number, number, number]
    const from = text(body.effective_from)
    const last = employee.salaries.at(-1)
    if (!DATE.test(from)) errors.effective_from = REQUIRED
    else if (!from.endsWith('-01')) errors.effective_from = { en: 'A salary starts on the first day of a month.', ar: 'يبدأ الراتب في اليوم الأول من الشهر.' }
    else if (last && from < last.effective_from) errors.effective_from = { en: 'A later salary is already recorded.', ar: 'سُجل راتب بتاريخ لاحق.' }
    else if (db.payrolls.some((p) => p.status !== 'draft' && p.month >= from.slice(0, 7))) {
      errors.effective_from = { en: 'The payroll of this month is already fixed. Choose a later month.', ar: 'ثُبّتت رواتب هذا الشهر. اختر شهرًا لاحقًا.' }
    }
    if (bad(errors)) return invalid(request, errors)
    const [basic, housing, transport, other] = amounts
    const row: DbSalary = { basic, housing, transport, other, effective_from: from, by: user.id, at: nowIso() }
    if (last?.effective_from === from) employee.salaries.pop()
    employee.salaries.push(row)
    return answer(toSalary(employee), 201)
  })),

  http.get(url('/hr/employees/:id/leave'), guarded('hr.view', ({ request, params, user }) => {
    if (!seesLeaveDetails(user)) return forbidden(request)
    const employee = findEmployee(params.id)
    if (!employee) return notFound(request)
    const data: MyLeave = {
      registered: true, year: today().slice(0, 4), balances: balancesOf(employee),
      requests: db.leave.filter((l) => l.employee_id === employee.id).toReversed().map((l) => toLeave(user, l)),
    }
    return HttpResponse.json({ data })
  })),

  http.get(url('/hr/documents'), guarded('hr.view', ({ request, user }) => {
    const { is, search } = query(request)
    const rows = db.employeeDocuments
      .filter((d) => is('employee', d.employee_id) && is('type', d.type) && is('state', expiryOf(d).state) && !hasLeft(findEmployee(d.employee_id)!))
      .map((d) => toEmployeeDocument(user, d))
      .filter((d) => normalize([d.employee.name.en, d.employee.name.ar, d.employee.id, d.number].join(' ')).includes(search))
    const page = paginate(request, rows, {
      expires_on: (d) => d.expires_on, employee: (d) => translate(request, d.employee.name), type: (d) => EMPLOYEE_DOCUMENT_TYPES.indexOf(d.type),
    }, 'expires_on')
    return HttpResponse.json({ ...page, meta: { ...page.meta, warning_days: WARNING_DAYS } })
  })),
  http.post(url('/hr/employees/:id/documents'), guarded('hr.manage', ({ request, params, user }) => {
    const employee = findEmployee(params.id)
    return employee ? saveDocument(request, user, employee) : notFound(request)
  })),
  http.put(url('/hr/documents/:id'), guarded('hr.manage', ({ request, params, user }) => {
    const document = db.employeeDocuments.find((d) => d.id === params.id)
    return document ? saveDocument(request, user, findEmployee(document.employee_id)!, document) : notFound(request)
  })),
  http.get(url('/hr/documents/:id/file'), guarded('hr.manage', async ({ request, params }) => {
    const stored = db.employeeDocuments.find((d) => d.id === params.id)?.file
    if (!stored) return notFound(request)
    const file = stored.key && (await readFile(stored.key))
    return file ? new HttpResponse(file, { headers: { 'Content-Type': stored.mime } }) : fail(410, translate(request, FILE_GONE))
  })),

  // ---- Leave

  // Open to everybody who can ask for leave. The figures are a sample that a specialist has to confirm.
  http.get(url('/leave-types'), guarded('leave.request', () => HttpResponse.json({ data: Object.values(leaveTypes) }))),

  http.get(url('/hr/leave'), guarded('hr.view', ({ request, user }) => {
    const { get, is, search } = query(request)
    const details = seesLeaveDetails(user)
    const rows = db.leave
      .filter((l) => is('status', l.status) && is('employee', l.employee_id) && (!get('type') || (details && l.type === get('type'))))
      .map((l) => toLeave(user, l))
      .filter((l) => normalize([l.id, l.employee.name.en, l.employee.name.ar].join(' ')).includes(search))
    return HttpResponse.json(paginate(request, rows, {
      from: (l) => l.from, employee: (l) => translate(request, l.employee.name), days: (l) => l.days, status: (l) => LEAVE_STATUSES.indexOf(l.status),
    }, 'status'))
  })),

  http.post(url('/hr/leave/preview'), guarded('hr.manage', async ({ request }) => {
    const body = await readBody(request)
    return previewLeave(request, body, findEmployee(body.employee_id))
  })),
  http.post(url('/hr/leave'), guarded('hr.manage', async ({ request, user }) => {
    const body = await readBody(request)
    return requestLeave(request, user, body, findEmployee(body.employee_id))
  })),

  http.post(url('/hr/leave/:id/decision'), guarded('leave.approve', async ({ request, params, user }) => {
    const leave = db.leave.find((l) => l.id === params.id)
    if (!leave) return notFound(request)
    const employee = findEmployee(leave.employee_id)!
    if (employee.user_id === user.id || leave.requested_by === user.id) return fail(403, translate(request, OWN_LEAVE))
    if (leave.status !== 'pending') return refuse(request, 'This request has already been decided.', 'سبق البت في هذا الطلب.')
    const { decision, reason } = await readBody(request)
    if (!isOneOf(['approved', 'rejected'], decision)) return invalid(request, { decision: INVALID })
    if (decision === 'rejected') {
      const errors = reasonError(reason)
      if (errors) return invalid(request, errors)
    } else {
      const left = balanceOf(employee, leave.type, leave.from.slice(0, 4), leave.id).remaining
      if (left !== null && leave.days > left) return refuse(request, `Only ${left} days are left.`, `المتبقي ${left} يومًا فقط.`)
    }
    Object.assign(leave, { status: decision, decided_by: user.id, decided_at: nowIso(), rejection: decision === 'rejected' ? typed(reason) : null })
    if (employee.user_id) {
      notify(
        { permission: 'leave.request', user_id: employee.user_id, url: '/my-hr' },
        decision === 'approved' ? { en: 'Leave approved', ar: 'اعتُمدت الإجازة' } : { en: 'Leave request rejected', ar: 'رُفض طلب الإجازة' },
        { en: `${leave.from} to ${leave.to}`, ar: `من ${leave.from} إلى ${leave.to}` },
      )
    }
    return answer(toLeave(user, leave))
  })),

  // ---- Payroll

  http.get(url('/hr/payroll'), guarded('hr.salaries', ({ request }) => {
    const { is } = query(request)
    return HttpResponse.json(paginate(request, db.payrolls.filter((p) => is('status', p.status)).map(toPayrollItem), {
      month: (p) => p.month, net: (p) => parseHundredths(p.net) ?? 0, status: (p) => PAYROLL_STATUSES.indexOf(p.status),
    }, '-month'))
  })),

  http.post(url('/hr/payroll'), financial('payroll.manage', async ({ request, user }) => {
    const month = text((await readBody(request)).month)
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return invalid(request, { month: REQUIRED })
    if (month > today().slice(0, 7)) return invalid(request, { month: { en: 'This month has not started.', ar: 'لم يبدأ هذا الشهر بعد.' } })
    if (db.payrolls.some((p) => p.month === month)) return invalid(request, { month: { en: 'There is already a payroll for this month.', ar: 'توجد رواتب لهذا الشهر من قبل.' } })
    if (isClosed(`${month}-01`)) return invalid(request, { month: CLOSED_PERIOD })
    const payroll: DbPayroll = {
      id: `PAY-${month}`, month, status: 'draft', lines: [], adjustments: {}, prepared_by: [user.id], created_at: nowIso(), submitted_at: null, approved: null,
      returned: null, paid: null,
    }
    if (linesOf(payroll).length === 0) return invalid(request, { month: { en: 'Nobody has a salary in this month.', ar: 'لا يوجد موظف براتب في هذا الشهر.' } })
    db.payrolls.push(payroll)
    return answer(toPayroll(user, payroll), 201)
  })),

  http.get(url('/hr/payroll/:id'), guarded('hr.salaries', ({ request, params, user }) => {
    const payroll = db.payrolls.find((p) => p.id === params.id)
    return payroll ? HttpResponse.json({ data: toPayroll(user, payroll) }) : notFound(request)
  })),

  http.put(url('/hr/payroll/:id/lines/:employee'), withPayroll('payroll.manage', 'draft', async ({ payroll, user, request, params }) => {
    const id = String(params.employee)
    const line = linesOf(payroll).find((l) => l.employee_id === id)
    if (!line) return notFound(request)
    const body = await readBody(request)
    const errors: Errors = {}
    const [addition, deduction] = [readMoney(body.addition), readMoney(body.deduction)]
    if (addition === null) errors.addition = INVALID
    else if (addition > 0 && !text(body.addition_note)) errors.addition_note = REQUIRED
    if (deduction === null) errors.deduction = INVALID
    else if (deduction > 0 && !text(body.deduction_note)) errors.deduction_note = REQUIRED
    else if (deduction > grossOf({ ...line, addition: addition ?? 0 })) errors.deduction = { en: 'This is more than the salary.', ar: 'المبلغ أكبر من الراتب.' }
    if (bad(errors)) return invalid(request, errors)
    const next = {
      addition: addition!, addition_note: addition ? text(body.addition_note) : '', deduction: deduction!, deduction_note: deduction ? text(body.deduction_note) : '',
    }
    if (addition || deduction) payroll.adjustments[id] = next
    else delete payroll.adjustments[id]
    if (!payroll.prepared_by.includes(user.id)) payroll.prepared_by.push(user.id)
    return answer(toPayroll(user, payroll))
  })),

  http.post(url('/hr/payroll/:id/submit'), withPayroll('payroll.manage', 'draft', ({ payroll, user }) => {
    payroll.lines = linesOf(payroll).map((l) => ({ ...NO_ADJUSTMENT, ...l }))
    if (!payroll.prepared_by.includes(user.id)) payroll.prepared_by.push(user.id)
    Object.assign(payroll, { status: 'submitted', submitted_at: nowIso(), returned: null })
    notify(
      { permission: 'payroll.approve', url: `/hr/payroll/${payroll.id}`, except: user.id },
      { en: 'Payroll waiting for approval', ar: 'رواتب بانتظار الاعتماد' }, { en: payroll.month, ar: payroll.month },
    )
    return answer(toPayroll(user, payroll))
  })),

  http.post(url('/hr/payroll/:id/approve'), withPayroll('payroll.approve', 'submitted', ({ payroll, user, request }) => {
    if (isClosed(payrollDate(payroll.month, today()))) return fail(409, translate(request, CLOSED_PERIOD))
    Object.assign(payroll, { status: 'approved', approved: { by: user.id, at: nowIso() } })
    notify(
      { permission: 'payroll.manage', url: `/hr/payroll/${payroll.id}`, except: user.id },
      { en: 'Payroll approved', ar: 'اعتُمدت الرواتب' }, { en: payroll.month, ar: payroll.month },
    )
    return answer(toPayroll(user, payroll))
  })),

  http.post(url('/hr/payroll/:id/return'), withPayroll('payroll.approve', 'submitted', async ({ payroll, user, request }) => {
    const { reason } = await readBody(request)
    const errors = reasonError(reason)
    if (errors) return invalid(request, errors)
    Object.assign(payroll, { status: 'draft', lines: [], submitted_at: null, returned: { reason: typed(reason), by: user.id, at: nowIso() } })
    notify(
      { permission: 'payroll.manage', url: `/hr/payroll/${payroll.id}`, except: user.id },
      { en: 'Payroll returned for changes', ar: 'أُعيدت الرواتب للتعديل' }, { en: payroll.month, ar: payroll.month },
    )
    return answer(toPayroll(user, payroll))
  })),

  // Records a payment made outside this system. Nothing is sent to a bank or to WPS.
  http.post(url('/hr/payroll/:id/pay'), withPayroll('payroll.manage', 'approved', async ({ payroll, user, request }) => {
    const body = await readBody(request)
    const errors: Errors = {}
    const [on, reference] = [text(body.paid_on), text(body.reference)]
    const problem = dateError(on)
    if (problem) errors.paid_on = problem
    else if (on < payroll.approved!.at.slice(0, 10)) errors.paid_on = { en: 'This is before the approval.', ar: 'هذا التاريخ قبل الاعتماد.' }
    if (!reference) errors.reference = REQUIRED
    if (bad(errors)) return invalid(request, errors)
    Object.assign(payroll, { status: 'paid', paid: { on, reference, by: user.id } })
    return answer(toPayroll(user, payroll))
  })),

  http.get(url('/hr/payroll/:id/payslips/:employee'), guarded('hr.salaries', ({ request, params }) => {
    const payroll = db.payrolls.find((p) => p.id === params.id)
    const data = payroll && toPayslip(payroll, String(params.employee))
    return data ? HttpResponse.json({ data }) : notFound(request)
  })),

  // ---- What everybody sees about themselves. The employee is always the signed-in person.

  http.get(url('/me/leave'), guarded('leave.request', ({ user }) => {
    const employee = employeeOf(user)
    const data: MyLeave = {
      registered: employee !== undefined, year: today().slice(0, 4), balances: employee ? balancesOf(employee) : [],
      requests: db.leave.filter((l) => l.employee_id === employee?.id).toReversed().map((l) => toLeave(user, l)),
    }
    return HttpResponse.json({ data })
  })),
  http.post(url('/me/leave/preview'), guarded('leave.request', async ({ request, user }) => previewLeave(request, await readBody(request), employeeOf(user)))),
  http.post(url('/me/leave'), guarded('leave.request', async ({ request, user }) => requestLeave(request, user, await readBody(request), employeeOf(user)))),
  http.post(url('/me/leave/:id/withdraw'), guarded('leave.request', ({ request, params, user }) => withdrawLeave(request, user, params.id))),

  http.get(url('/me/payslips'), guarded('leave.request', ({ user }) => {
    const employee = employeeOf(user)
    const data = employee
      ? db.payrolls.filter(isFinal).toSorted((a, b) => b.month.localeCompare(a.month)).flatMap((p): PayslipItem[] => {
          const slip = toPayslip(p, employee.id)
          return slip ? [{ id: p.id, month: p.month, net: slip.net, paid_on: slip.paid_on }] : []
        })
      : []
    return HttpResponse.json({ data })
  })),
  http.get(url('/me/payslips/:id'), guarded('leave.request', ({ request, params, user }) => {
    const [employee, payroll] = [employeeOf(user), db.payrolls.find((p) => p.id === params.id)]
    const data = employee && payroll && toPayslip(payroll, employee.id)
    return data ? HttpResponse.json({ data }) : notFound(request)
  })),
]
