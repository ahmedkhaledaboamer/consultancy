import { DATE, MONEY, REASON, REQUIRED, SEARCH } from '../text'
import type { ContractModule } from '../types'

const DETAILS =
  'Without `hr.manage` or `leave.approve` the kind, the note and the reason of a rejection are null. `days` then counts every calendar day, because the way of counting would give the kind away. One’s own leave is always complete.'
const PAPERS = 'Without `hr.manage` a number shows only its last three characters, or none when it is short, and `file` is null.'
const SELF = 'Always the signed-in person. Nobody else can be asked for.'
const RUNNING = 'Also while a request with the same key is still running.'
const AMOUNT = 'Empty, or a decimal string with up to 12 digits and 2 decimals.'
const NOBODY = 'Nobody decides about a payroll they prepared, whatever their role.'
const EMPLOYEE = {
  name_en: 'Required without an account. With one, the name, the title and the email are those of the account.', name_ar: 'The same.', title_en: 'The same.',
  title_ar: 'The same.', email: 'The same, and an email address.', department: 'One of the departments.', nationality: 'Required, an ISO 3166 country code.',
  phone: 'Required, 7 to 20 digits, spaces, brackets or hyphens, with an optional leading `+`.', joined_on: DATE, left_on: 'Empty, or a day not before `joined_on`.',
}
const PAPER = {
  type: 'One of the kinds of papers.', number: REQUIRED, issued_on: 'Empty or `YYYY-MM-DD`.', expires_on: 'Required, `YYYY-MM-DD`, after `issued_on`.',
  file: 'Empty, or a finished upload of this user.',
}
const LEAVE = {
  type: 'One of the kinds of leave.',
  from: 'Required, `YYYY-MM-DD`, within the employment, with no other leave on these days and at least one day that counts.',
  to: 'Required, not before `from`, in the same calendar year, and with no more days than are left.',
}
const FOR_EMPLOYEE = { employee_id: 'Required, an employee.', ...LEAVE }
const FOR_SELF = { ...LEAVE, employee_id: 'Answers here when the user has no employee record.' }
const TELL_APPROVERS = 'Notifies everybody with `leave.approve` except the user, with the name and the dates and never the kind of leave.'
const STAGE = `The payroll is not at that stage. ${RUNNING}`

export const hr: ContractModule = {
  name: 'hr',
  title: 'HR',
  description: 'Employees, their papers, leave and payroll. The addresses under `/me` are what everybody sees about themselves. Salaries need `hr.salaries`, which administrators do not have.',
  sources: ['src/features/hr/types.ts', 'src/features/billing/types.ts', 'src/lib/types.ts', 'contract/wire/hr.ts', 'contract/wire/common.ts'],
  operations: [
    {
      id: 'getHrSummary', method: 'get', path: '/hr/summary', service: ['hrApi.summary'], access: 'hr.view',
      summary: 'Figures about staff: employees, who is away today, papers that expire and leave that waits.',
      ok: { status: 200, one: 'HrSummary' },
      rules: ['People who have left are not counted.'],
    },
    {
      id: 'listEmployees', method: 'get', path: '/hr/employees', service: ['hrApi.employees'], access: 'hr.view',
      summary: 'Employees, with search and filters.',
      query: { search: `${SEARCH} Looks in the number, the name and the title.`, department: 'Department|A department.', status: '`active` or `left`.' },
      ok: { status: 200, page: 'EmployeeItem', sort: ['name', 'joined_on', 'department', 'documents'], defaultSort: 'name' },
      rules: ['`documents` is the most urgent state among the papers of the person, and how many are in it.', '`on_leave` says that somebody is away today, not why.'],
    },
    {
      id: 'listLinkableUsers', method: 'get', path: '/hr/employees/linkable', service: ['hrApi.linkable'], access: 'hr.manage',
      summary: 'Accounts of staff that have no employee record yet.',
      ok: { status: 200, list: 'Person' },
      rules: ['Client accounts and deactivated ones are left out.'],
    },
    {
      id: 'createEmployee', method: 'post', path: '/hr/employees', service: ['hrApi.createEmployee'], access: 'hr.manage',
      summary: 'Adds an employee, with or without an account.',
      body: 'EmployeeInput', validation: { user_id: 'Empty, or an account of staff without an employee record.', ...EMPLOYEE },
      ok: { status: 201, one: 'Employee' },
      audit: null,
    },
    {
      id: 'getEmployee', method: 'get', path: '/hr/employees/{id}', service: ['hrApi.employee'], access: 'hr.view',
      matter: 'Without `hr.manage` the emergency contact is null. A salary is never part of this answer.',
      summary: 'One employee.',
      ok: { status: 200, one: 'Employee' },
      rules: ['`account_warning` is true when somebody has left and their account still works. Nothing closes the account by itself.'],
    },
    {
      id: 'updateEmployee', method: 'put', path: '/hr/employees/{id}', service: ['hrApi.updateEmployee'], access: 'hr.manage',
      summary: 'Changes an employee, or records the last day.',
      body: 'EmployeeInput', validation: EMPLOYEE,
      ok: { status: 200, one: 'Employee' },
      rules: ['`user_id` is ignored: the account of an employee stays the same.', 'Name, title and email of somebody with an account change under Settings.'],
      audit: null,
    },
    {
      id: 'getSalary', method: 'get', path: '/hr/employees/{id}/salary', service: ['hrApi.salary'], access: 'hr.salaries',
      summary: 'The present salary of an employee and the earlier ones.',
      ok: { status: 200, one: 'Salary' },
    },
    {
      id: 'setSalary', method: 'post', path: '/hr/employees/{id}/salary', service: ['hrApi.setSalary'], access: { all: ['hr.manage', 'hr.salaries'] },
      summary: 'Records a new salary from the first day of a month.',
      body: 'SalaryInput',
      validation: {
        basic: MONEY, housing: AMOUNT, transport: AMOUNT, other: AMOUNT,
        effective_from: 'Required, the first day of a month. Not before the last salary, and after every month whose payroll is submitted, approved or paid.',
      },
      ok: { status: 201, one: 'Salary' },
      rules: ['Earlier salaries stay on record. A second one for the same month replaces the first.', 'One person can record it alone. The payroll that uses it needs a second person.'],
      audit: null,
    },
    {
      id: 'getEmployeeLeave', method: 'get', path: '/hr/employees/{id}/leave', service: ['hrApi.employeeLeave'],
      access: { all: ['hr.view', { any: ['hr.manage', 'leave.approve'] }] },
      summary: 'The balances of this year and all requests of one employee.',
      ok: { status: 200, one: 'MyLeave' },
    },
    {
      id: 'listEmployeeDocuments', method: 'get', path: '/hr/documents', service: ['hrApi.documents'], access: 'hr.view', matter: PAPERS,
      summary: 'Passports, visas, permits and other papers of employees, by expiry date.',
      query: {
        search: `${SEARCH} Looks in the name and the number of the employee, and in the number of the paper as far as the user sees it.`,
        type: 'EmployeeDocumentType|A kind of paper.', state: 'ExpiryState|`expired`, `expiring` or `valid`.', employee: 'An employee id.',
      },
      ok: { status: 200, page: 'EmployeeDocument', sort: ['expires_on', 'employee', 'type'], defaultSort: 'expires_on', meta: 'EmployeeDocumentListMeta' },
      rules: ['Papers of people who have left are not listed.', 'A paper is `expiring` from 60 days before its last day.'],
    },
    {
      id: 'addEmployeeDocument', method: 'post', path: '/hr/employees/{id}/documents', service: ['hrApi.addDocument'], access: 'hr.manage',
      summary: 'Adds a paper to an employee.',
      body: 'EmployeeDocumentRequest', validation: PAPER,
      ok: { status: 201, one: 'EmployeeDocument' },
      effects: ['Uses up the upload.'],
      audit: null,
    },
    {
      id: 'updateEmployeeDocument', method: 'put', path: '/hr/documents/{id}', service: ['hrApi.updateDocument'], access: 'hr.manage',
      summary: 'Changes a paper, such as a renewed visa.',
      body: 'EmployeeDocumentRequest', validation: PAPER,
      ok: { status: 200, one: 'EmployeeDocument' },
      rules: ['Without a new file the stored one stays.', 'The earlier number and dates are not kept.'],
      audit: null,
    },
    {
      id: 'downloadEmployeeDocument', method: 'get', path: '/hr/documents/{id}/file', service: ['hrApi.documentFile'], access: 'hr.manage',
      summary: 'The file of a paper.',
      errors: { 404: 'Also when there is no file.', 410: 'The file is no longer stored.' },
      ok: { status: 200, file: true },
      audit: null,
    },
    {
      id: 'listLeaveTypes', method: 'get', path: '/leave-types', service: ['hrApi.leaveTypes'], access: 'leave.request',
      summary: 'The kinds of leave, with the days of a year and the way of counting.',
      ok: { status: 200, list: 'LeaveType' },
      rules: ['The figures are a sample, marked with `verified: false`. A specialist in UAE labour law has to set them. The interface says so.'],
    },
    {
      id: 'listLeaveRequests', method: 'get', path: '/hr/leave', service: ['hrApi.leave'], access: 'hr.view', matter: DETAILS,
      summary: 'Leave requests, with search and filters.',
      query: {
        search: `${SEARCH} Looks in the number of the request and the name.`, status: 'LeaveStatus|A leave status.',
        type: 'LeaveTypeCode|A kind of leave. For people who may not see the kind, the answer is empty.', employee: 'An employee id.',
      },
      ok: { status: 200, page: 'LeaveRequest', sort: ['from', 'employee', 'days', 'status'], defaultSort: 'status' },
    },
    {
      id: 'previewEmployeeLeave', method: 'post', path: '/hr/leave/preview', service: ['hrApi.previewLeave'], access: 'hr.manage',
      summary: 'Counts the days of leave for an employee, and what is left afterwards.',
      body: 'EmployeeLeaveRequest', validation: FOR_EMPLOYEE,
      ok: { status: 200, one: 'LeavePreview' },
      rules: ['The server counts. Working days are Monday to Friday, and public holidays are not known to the mock.'],
    },
    {
      id: 'requestEmployeeLeave', method: 'post', path: '/hr/leave', service: ['hrApi.requestLeave'], access: 'hr.manage',
      summary: 'Asks for leave in the name of an employee.',
      body: 'EmployeeLeaveRequest', validation: FOR_EMPLOYEE,
      ok: { status: 201, one: 'LeaveRequest' },
      rules: ['Somebody else has to approve it, never the person who asked.'],
      effects: [TELL_APPROVERS],
      audit: null,
    },
    {
      id: 'decideLeave', method: 'post', path: '/hr/leave/{id}/decision', service: ['hrApi.decideLeave'], access: 'leave.approve',
      summary: 'Approves or rejects a leave request.',
      body: 'LeaveDecisionRequest', validation: { decision: '`approved` or `rejected`.', reason: `Rejection: ${REASON.charAt(0).toLowerCase()}${REASON.slice(1)}` },
      errors: { 403: 'Also for one’s own leave, and for a request one made for somebody else.', 409: 'The request has been decided or withdrawn, or too few days are left.' },
      ok: { status: 200, one: 'LeaveRequest' },
      effects: ['Notifies the employee, if they have an account.'],
      audit: null,
    },
    {
      id: 'listPayrolls', method: 'get', path: '/hr/payroll', service: ['hrApi.payrolls'], access: 'hr.salaries',
      summary: 'Payrolls by month, with their totals.',
      query: { status: 'PayrollStatus|A payroll status.' },
      ok: { status: 200, page: 'PayrollItem', sort: ['month', 'net', 'status'], defaultSort: '-month' },
    },
    {
      id: 'createPayroll', method: 'post', path: '/hr/payroll', service: ['hrApi.createPayroll'], access: 'payroll.manage', financial: true,
      summary: 'Prepares the payroll of a month.',
      body: 'CreatePayrollRequest',
      validation: { month: 'Required, `YYYY-MM`, not a month to come, not closed, without a payroll, and with at least one person who has a salary.' },
      ok: { status: 201, one: 'Payroll' },
      rules: [
        'Everybody who was employed on a day of the month and has a salary, each with the salary of a whole month. See the open questions.',
        'A draft follows the salaries as they are now. The amounts are fixed when it is submitted.',
        'Unpaid leave is not taken off by itself. End-of-service benefits are not calculated at all.',
      ],
      audit: null,
    },
    {
      id: 'getPayroll', method: 'get', path: '/hr/payroll/{id}', service: ['hrApi.payroll'], access: 'hr.salaries',
      summary: 'One payroll with a line for each employee.',
      ok: { status: 200, one: 'Payroll' },
    },
    {
      id: 'adjustPayrollLine', method: 'put', path: '/hr/payroll/{id}/lines/{employee}', service: ['hrApi.adjustPayroll'], access: 'payroll.manage', financial: true,
      summary: 'Sets the addition and the deduction of one person for this month.',
      params: { employee: 'An employee id.' },
      body: 'AdjustmentInput',
      validation: { addition: AMOUNT, addition_note: 'Required with an addition.', deduction: `${AMOUNT} At most the gross amount of the line.`, deduction_note: 'Required with a deduction.' },
      errors: { 404: 'Also for an employee who is not on this payroll.', 409: `The payroll is not a draft. ${RUNNING}` },
      ok: { status: 200, one: 'Payroll' },
      rules: ['Whoever changes a line has prepared the payroll, and cannot approve it.'],
      audit: null,
    },
    {
      id: 'submitPayroll', method: 'post', path: '/hr/payroll/{id}/submit', service: ['hrApi.movePayroll'], access: 'payroll.manage', financial: true,
      summary: 'Sends a draft payroll for approval, and fixes its amounts.',
      errors: { 409: STAGE },
      ok: { status: 200, one: 'Payroll' },
      effects: ['Notifies everybody with `payroll.approve` except the user.'],
      audit: null,
    },
    {
      id: 'approvePayroll', method: 'post', path: '/hr/payroll/{id}/approve', service: ['hrApi.movePayroll'], access: 'payroll.approve', financial: true,
      summary: 'Approves a submitted payroll. From here on it is locked.',
      errors: { 403: 'Also for everybody who prepared it.', 409: `The payroll is not submitted, or its month is closed. ${RUNNING}` },
      ok: { status: 200, one: 'Payroll' },
      rules: [NOBODY, 'An approved payroll cannot be corrected or taken back. See the open questions.'],
      effects: [
        'Posts the salaries of the month as one total, dated on the last day of the month, or today when that comes first.',
        'Everybody on it can read their own payslip.', 'Notifies everybody with `payroll.manage` except the user.',
      ],
      audit: null,
    },
    {
      id: 'returnPayroll', method: 'post', path: '/hr/payroll/{id}/return', service: ['hrApi.movePayroll'], access: 'payroll.approve', financial: true,
      summary: 'Sends a submitted payroll back with a reason.',
      body: 'ReasonRequest', validation: { reason: REASON },
      errors: { 403: 'Also for everybody who prepared it.', 409: STAGE },
      ok: { status: 200, one: 'Payroll' },
      rules: [NOBODY],
      effects: ['The payroll is a draft again and follows the present salaries.', 'Notifies everybody with `payroll.manage` except the user.'],
      audit: null,
    },
    {
      id: 'payPayroll', method: 'post', path: '/hr/payroll/{id}/pay', service: ['hrApi.movePayroll'], access: 'payroll.manage', financial: true,
      summary: 'Records that an approved payroll was paid.',
      body: 'PayPayrollRequest', validation: { paid_on: 'Required, `YYYY-MM-DD`, from the day of the approval to today, and not in a closed month.', reference: REQUIRED },
      errors: { 409: STAGE },
      ok: { status: 200, one: 'Payroll' },
      rules: ['The payment is made outside the application. Nothing is sent to a bank or to a wage protection system.'],
      effects: ['Posts the payment in the books.'],
      audit: null,
    },
    {
      id: 'getPayslip', method: 'get', path: '/hr/payroll/{id}/payslips/{employee}', service: ['hrApi.payslip'], access: 'hr.salaries',
      summary: 'The payslip of one employee, to print.',
      params: { id: 'The id of the payroll.', employee: 'An employee id.' },
      errors: { 404: 'Also until the payroll is approved, and for an employee who is not on it.' },
      ok: { status: 200, one: 'Payslip' },
    },
    {
      id: 'getMyLeave', method: 'get', path: '/me/leave', service: ['hrApi.myLeave'], access: 'leave.request', matter: SELF,
      summary: 'One’s own balances of this year and leave requests.',
      ok: { status: 200, one: 'MyLeave' },
      rules: ['`registered` is false when HR has not made an employee record for the account yet. The lists are then empty.'],
    },
    {
      id: 'previewMyLeave', method: 'post', path: '/me/leave/preview', service: ['hrApi.previewLeave'], access: 'leave.request', matter: SELF,
      summary: 'Counts the days of one’s own leave, and what is left afterwards.',
      body: 'LeaveInput', validation: FOR_SELF,
      ok: { status: 200, one: 'LeavePreview' },
    },
    {
      id: 'requestMyLeave', method: 'post', path: '/me/leave', service: ['hrApi.requestLeave'], access: 'leave.request', matter: SELF,
      summary: 'Asks for leave for oneself.',
      body: 'LeaveInput', validation: FOR_SELF,
      ok: { status: 201, one: 'LeaveRequest' },
      effects: [TELL_APPROVERS],
      audit: null,
    },
    {
      id: 'withdrawLeave', method: 'post', path: '/me/leave/{id}/withdraw', service: ['hrApi.withdrawLeave'], access: 'leave.request',
      matter: 'One’s own leave, or a request one made for somebody else. Otherwise 403.',
      summary: 'Takes a leave request back.',
      errors: { 409: 'The request was rejected or withdrawn, or the approved leave has begun.' },
      ok: { status: 200, one: 'LeaveRequest' },
      rules: ['Waiting requests, and approved leave until the day before it begins. The days go back to the balance.'],
      audit: null,
    },
    {
      id: 'listMyPayslips', method: 'get', path: '/me/payslips', service: ['hrApi.myPayslips'], access: 'leave.request', matter: SELF,
      summary: 'One’s own payslips, newest first.',
      ok: { status: 200, list: 'PayslipItem' },
      rules: ['Only from payrolls that are approved or paid.'],
    },
    {
      id: 'getMyPayslip', method: 'get', path: '/me/payslips/{id}', service: ['hrApi.myPayslip'], access: 'leave.request', matter: SELF,
      summary: 'One of one’s own payslips, to print.',
      params: { id: 'The id of the payroll.' },
      errors: { 404: 'Also when the payroll is not approved, or the user is not on it.' },
      ok: { status: 200, one: 'Payslip' },
    },
  ],
}
