import { api, type Paginated, type Resource } from '@/lib/api-client'
import type { Person } from '@/lib/types'
import type {
  AdjustmentInput, Employee, EmployeeDocument, EmployeeDocumentInput, EmployeeInput, EmployeeItem, HrFilters, HrSummary, LeaveInput, LeavePreview,
  LeaveRequest, LeaveType, MyLeave, Payroll, PayrollItem, Payslip, PayslipItem, Salary, SalaryInput,
} from './types'

const data = async <T>(answer: Promise<Resource<T>>) => (await answer).data
const get = <T>(path: string, signal?: AbortSignal) => data(api.get<Resource<T>>(path, { signal }))
const list = <T, M extends object = object>(path: string) => (filters: HrFilters, signal?: AbortSignal) =>
  api.get<Paginated<T, M>>(path, { params: { ...filters }, signal })

type DocumentBody = Omit<EmployeeDocumentInput, 'file'> & { file: string | null }

export const hrApi = {
  summary: (signal?: AbortSignal) => get<HrSummary>('/hr/summary', signal),
  employees: list<EmployeeItem>('/hr/employees'),
  linkable: (signal?: AbortSignal) => get<Person[]>('/hr/employees/linkable', signal),
  employee: (id: string, signal?: AbortSignal) => get<Employee>(`/hr/employees/${id}`, signal),
  createEmployee: (input: EmployeeInput) => data(api.post<Resource<Employee>>('/hr/employees', input)),
  updateEmployee: (id: string, input: EmployeeInput) => data(api.put<Resource<Employee>>(`/hr/employees/${id}`, input)),
  salary: (id: string, signal?: AbortSignal) => get<Salary>(`/hr/employees/${id}/salary`, signal),
  setSalary: (id: string, input: SalaryInput) => data(api.post<Resource<Salary>>(`/hr/employees/${id}/salary`, input)),
  employeeLeave: (id: string, signal?: AbortSignal) => get<MyLeave>(`/hr/employees/${id}/leave`, signal),

  documents: list<EmployeeDocument, { warning_days: number }>('/hr/documents'),
  addDocument: (employee: string, input: DocumentBody) => data(api.post<Resource<EmployeeDocument>>(`/hr/employees/${employee}/documents`, input)),
  updateDocument: (id: string, input: DocumentBody) => data(api.put<Resource<EmployeeDocument>>(`/hr/documents/${id}`, input)),
  documentFile: (id: string) => api.file(`/hr/documents/${id}/file`),

  leaveTypes: (signal?: AbortSignal) => get<LeaveType[]>('/leave-types', signal),
  leave: list<LeaveRequest>('/hr/leave'),
  decideLeave: (id: string, decision: 'approved' | 'rejected', reason?: string) =>
    data(api.post<Resource<LeaveRequest>>(`/hr/leave/${id}/decision`, { decision, reason })),

  payrolls: list<PayrollItem>('/hr/payroll'),
  payroll: (id: string, signal?: AbortSignal) => get<Payroll>(`/hr/payroll/${id}`, signal),
  createPayroll: (month: string, idempotencyKey: string) => data(api.post<Resource<Payroll>>('/hr/payroll', { month }, { idempotencyKey })),
  adjustPayroll: (id: string, employee: string, input: AdjustmentInput, idempotencyKey: string) =>
    data(api.put<Resource<Payroll>>(`/hr/payroll/${id}/lines/${employee}`, input, { idempotencyKey })),
  movePayroll: (id: string, action: 'submit' | 'approve' | 'return' | 'pay', body: object | undefined, idempotencyKey: string) =>
    data(api.post<Resource<Payroll>>(`/hr/payroll/${id}/${action}`, body, { idempotencyKey })),
  payslip: (id: string, employee: string, signal?: AbortSignal) => get<Payslip>(`/hr/payroll/${id}/payslips/${employee}`, signal),

  myLeave: (signal?: AbortSignal) => get<MyLeave>('/me/leave', signal),
  myPayslips: (signal?: AbortSignal) => get<PayslipItem[]>('/me/payslips', signal),
  myPayslip: (id: string, signal?: AbortSignal) => get<Payslip>(`/me/payslips/${id}`, signal),

  /** With an employee, HR asks for somebody else. Without one, people ask for themselves. */
  requestLeave: (input: LeaveInput, employee?: string) =>
    data(api.post<Resource<LeaveRequest>>(employee ? '/hr/leave' : '/me/leave', { ...input, employee_id: employee })),
  previewLeave: (input: LeaveInput, employee: string | undefined, signal?: AbortSignal) =>
    data(api.post<Resource<LeavePreview>>(`${employee ? '/hr' : '/me'}/leave/preview`, { ...input, employee_id: employee }, { signal })),
  withdrawLeave: (id: string) => data(api.post<Resource<LeaveRequest>>(`/me/leave/${id}/withdraw`)),
}
