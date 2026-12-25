import { db } from '@/mocks/db'
import { addDays, today } from '@/mocks/db/clock'
import { as, send, sendTwice, upload } from '../harness'

const REASON = 'Checked with the team'
const employee = {
  user_id: '', name_en: 'Sample Assistant', name_ar: 'مساعد تجريبي', title_en: 'Office Assistant', title_ar: 'مساعد إداري', email: 'assistant@office.example',
  department: 'operations', nationality: 'AE', phone: '+971 50 000 0000', joined_on: addDays(today(), -30), left_on: '', emergency_contact: '+971 50 111 1111',
}
const paper = { type: 'passport', number: 'P0000001', issued_on: addDays(today(), -400), expires_on: addDays(today(), 1200), file: null }
const salary = { basic: '3000.00', housing: '1200.00', transport: '400.00', other: '', effective_from: `${today().slice(0, 7)}-01` }

/** Monday to Wednesday, some weeks from now and within one year. */
function leave(weeks: number) {
  let from = addDays(today(), weeks * 7)
  while (new Date(`${from}T00:00:00Z`).getUTCDay() !== 1) from = addDays(from, 1)
  while (from.slice(0, 4) !== addDays(from, 2).slice(0, 4)) from = addDays(from, 7)
  return { type: 'annual', from, to: addDays(from, 2), note: 'Family visit' }
}

export default async function hr() {
  const month = today().slice(0, 7)
  as('hr')
  await send('getHrSummary')
  await send('listEmployees', { query: { search: 'layla', department: 'legal', status: 'active', sort: '-joined_on' } })
  await send('listEmployees', { query: { per_page: 100 } })
  await send('listLinkableUsers')
  const { id } = await send<{ id: string }>('createEmployee', { body: employee })
  await send('updateEmployee', { path: { id }, body: { ...employee, phone: '+971 50 222 2222' } })
  await send('updateEmployee', { path: { id }, body: { ...employee, left_on: addDays(today(), -31) }, status: 422 })
  await send('getEmployee', { path: { id: 'EMP-003' } })
  await send('setSalary', { path: { id }, body: salary })
  await send('setSalary', { path: { id }, body: { ...salary, effective_from: `${month}-02` }, status: 422 })
  await send('getSalary', { path: { id: 'EMP-003' } })

  await send('listEmployeeDocuments', { query: { search: 'layla', type: 'visa', state: 'expiring', employee: 'EMP-003', sort: 'type' } })
  await send('addEmployeeDocument', { path: { id }, body: { ...paper, expires_on: '' }, status: 422 })
  const added = await send<{ id: string }>('addEmployeeDocument', { path: { id }, body: { ...paper, file: await upload('passport.pdf') } })
  const at = { path: { id: added.id } }
  await send('updateEmployeeDocument', { ...at, body: { ...paper, number: 'P0000002' } })
  await send('updateEmployeeDocument', { ...at, body: { ...paper, number: '' }, status: 422 })
  await send('downloadEmployeeDocument', at)
  db.employeeDocuments.find((row) => row.id === added.id)!.file!.key = 'lost'
  await send('downloadEmployeeDocument', { ...at, status: 410 })
  await send('downloadEmployeeDocument', { path: { id: 'EDC-001' }, status: 404 })

  await send('listLeaveTypes')
  await send('getEmployeeLeave', { path: { id: 'EMP-003' } })
  await send('previewEmployeeLeave', { body: { ...leave(6), employee_id: 'EMP-008' } })
  const asked = await send<{ id: string }>('requestEmployeeLeave', { body: { ...leave(6), employee_id: 'EMP-008' } })
  const request = { path: { id: asked.id } }
  await send('decideLeave', { ...request, body: { decision: 'approved' }, status: 403 })
  as('partner')
  await send('decideLeave', { ...request, body: { decision: 'rejected', reason: 'no' }, status: 422 })
  await send('decideLeave', { ...request, body: { decision: 'approved' } })
  await send('decideLeave', { ...request, body: { decision: 'approved' }, status: 409 })
  await send('withdrawLeave', { path: { id: 'LV-0005' }, status: 403 })
  as('hr')
  await send('withdrawLeave', request)
  await send('withdrawLeave', { ...request, status: 409 })
  await send('listLeaveRequests', { query: { search: 'lv', status: 'pending', type: 'annual', employee: 'EMP-007', sort: 'from' } })
  await send('listLeaveRequests', { query: { per_page: 100 } })

  // The payroll of this month is there already, so a new one needs a month without.
  db.payrolls = db.payrolls.filter((row) => row.month !== month)
  const payroll = { path: { id: `PAY-${month}` } }
  await sendTwice('createPayroll', { body: { month } })
  await send('createPayroll', { body: { month }, status: 422 })
  const line = { path: { ...payroll.path, employee: 'EMP-003' } }
  const bonus = { addition: '500.00', addition_note: 'Bonus', deduction: '', deduction_note: '' }
  await send('adjustPayrollLine', { ...line, body: bonus })
  await send('adjustPayrollLine', { ...line, body: { ...bonus, addition_note: '' }, status: 422 })
  await send('submitPayroll', payroll)
  await send('submitPayroll', { ...payroll, status: 409 })
  await send('adjustPayrollLine', { ...line, body: bonus, status: 409 })
  await send('payPayroll', { ...payroll, body: { paid_on: today(), reference: 'SAL-1' }, status: 409 })
  as('partner')
  await send('returnPayroll', { ...payroll, body: { reason: '' }, status: 422 })
  await send('returnPayroll', { ...payroll, body: { reason: REASON } })
  await send('returnPayroll', { ...payroll, body: { reason: REASON }, status: 409 })
  await send('approvePayroll', { ...payroll, status: 409 })
  as('hr')
  await send('submitPayroll', payroll)
  await send('getPayslip', { ...line, status: 404 })
  as('partner')
  await send('approvePayroll', payroll)
  as('hr')
  await send('payPayroll', { ...payroll, body: { paid_on: today(), reference: '' }, status: 422 })
  await send('payPayroll', { ...payroll, body: { paid_on: today(), reference: `SAL-${month}` } })
  await send('getPayroll', payroll)
  await send('listPayrolls', { query: { status: 'paid', sort: '-net' } })
  await send('getPayslip', line)

  as('consultant')
  await send('getMyLeave')
  await send('previewMyLeave', { body: leave(8) })
  const mine = await send<{ id: string }>('requestMyLeave', { body: leave(8) })
  await send('withdrawLeave', { path: { id: mine.id } })
  await send('listMyPayslips')
  await send('getMyPayslip', payroll)

  // Without hr.manage: no emergency contact, masked numbers, no files, and nobody's reason to be away.
  as('admin')
  await send('getEmployee', { path: { id: 'EMP-003' } })
  await send('listEmployees', { query: { sort: 'documents' } })
  await send('listEmployeeDocuments', { query: { per_page: 100 } })
  await send('listLeaveRequests', { query: { per_page: 100 } })
  await send('getEmployeeLeave', { path: { id: 'EMP-003' }, status: 403 })
}
