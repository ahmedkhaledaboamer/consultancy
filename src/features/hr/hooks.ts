import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useApiMutation } from '@/lib/use-api-mutation'
import { useFinancialMutation } from '@/lib/use-financial-mutation'
import { withUpload } from '@/features/documents/upload-file'
import { hrApi } from './api'
import type { AdjustmentInput, EmployeeDocumentInput, EmployeeInput, HrFilters, LeaveInput, SalaryInput } from './types'

export const useHrSummary = () => useQuery({ queryKey: ['hr', 'summary'], queryFn: ({ signal }) => hrApi.summary(signal) })

const page = <T,>(name: string, load: (filters: HrFilters, signal?: AbortSignal) => Promise<T>) =>
  function usePage(filters: HrFilters) {
    return useQuery({ queryKey: ['hr', name, filters], queryFn: ({ signal }) => load(filters, signal), placeholderData: keepPreviousData })
  }
export const useEmployees = page('employees', hrApi.employees)
export const useEmployeeDocuments = page('documents', hrApi.documents)
export const useLeaveRequests = page('leave', hrApi.leave)
export const usePayrolls = page('payrolls', hrApi.payrolls)

export const useEmployee = (id: string) =>
  useQuery({ queryKey: ['hr', 'employee', id], queryFn: ({ signal }) => hrApi.employee(id, signal), enabled: id !== '' })
export const useLinkableUsers = (enabled: boolean) =>
  useQuery({ queryKey: ['hr', 'linkable'], queryFn: ({ signal }) => hrApi.linkable(signal), enabled })
export const useSalary = (id: string) => useQuery({ queryKey: ['hr', 'salary', id], queryFn: ({ signal }) => hrApi.salary(id, signal) })
export const useEmployeeLeave = (id: string) =>
  useQuery({ queryKey: ['hr', 'employee-leave', id], queryFn: ({ signal }) => hrApi.employeeLeave(id, signal) })
export const useLeaveTypes = () =>
  useQuery({ queryKey: ['hr', 'leave-types'], queryFn: ({ signal }) => hrApi.leaveTypes(signal), staleTime: Infinity })
export const usePayroll = (id: string) => useQuery({ queryKey: ['hr', 'payroll', id], queryFn: ({ signal }) => hrApi.payroll(id, signal) })
export const useMyLeave = () => useQuery({ queryKey: ['hr', 'my-leave'], queryFn: ({ signal }) => hrApi.myLeave(signal) })
export const useMyPayslips = () => useQuery({ queryKey: ['hr', 'my-payslips'], queryFn: ({ signal }) => hrApi.myPayslips(signal) })
/** Without an employee it is one's own payslip. */
export const usePayslip = (id: string, employee?: string) =>
  useQuery({
    queryKey: ['hr', 'payslip', id, employee],
    queryFn: ({ signal }) => (employee ? hrApi.payslip(id, employee, signal) : hrApi.myPayslip(id, signal)),
  })
/** The API counts the days. The UI never does. */
export const useLeavePreview = (input: LeaveInput, employee: string | undefined, enabled: boolean) =>
  useQuery({
    queryKey: ['hr', 'leave-preview', input, employee], queryFn: ({ signal }) => hrApi.previewLeave(input, employee, signal), enabled, retry: false,
  })

export const useSaveEmployee = (id?: string) =>
  useApiMutation((input: EmployeeInput) => (id ? hrApi.updateEmployee(id, input) : hrApi.createEmployee(input)))
export const useSaveEmployeeDocument = (employee: string, id?: string) =>
  useApiMutation(({ file, ...input }: EmployeeDocumentInput) =>
    withUpload(file, 'file', (upload) => {
      const body = { ...input, file: upload }
      return id ? hrApi.updateDocument(id, body) : hrApi.addDocument(employee, body)
    }))
export const useSetSalary = (id: string) => useApiMutation((input: SalaryInput) => hrApi.setSalary(id, input))
export const useRequestLeave = (employee?: string) => useApiMutation((input: LeaveInput) => hrApi.requestLeave(input, employee))
export const useWithdrawLeave = () => useApiMutation(hrApi.withdrawLeave)
export const useDecideLeave = (id: string) =>
  useApiMutation((input: { decision: 'approved' | 'rejected'; reason?: string }) => hrApi.decideLeave(id, input.decision, input.reason))
export const useCreatePayroll = () => useFinancialMutation(hrApi.createPayroll)
export const useAdjustPayroll = (id: string, employee: string) =>
  useFinancialMutation((input: AdjustmentInput, key) => hrApi.adjustPayroll(id, employee, input, key))
export const useMovePayroll = (id: string) =>
  useFinancialMutation((input: { action: 'submit' | 'approve' | 'return' | 'pay'; body?: object }, key) => hrApi.movePayroll(id, input.action, input.body, key))
