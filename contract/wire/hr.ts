import type { EmployeeDocumentInput, LeaveInput } from '@/features/hr/types'

/** The form with the file replaced by the id of its upload. */
export type EmployeeDocumentRequest = Omit<EmployeeDocumentInput, 'file'> & { file: string | null }

/** Added to `meta` of the list. */
export interface EmployeeDocumentListMeta {
  /** Days before the end of a paper from which it counts as expiring. */
  warning_days: number
}

/** Leave that HR asks for in the name of somebody else. */
export interface EmployeeLeaveRequest extends LeaveInput {
  employee_id: string
}

export interface LeaveDecisionRequest {
  decision: 'approved' | 'rejected'
  /** Only for a rejection. */
  reason?: string
}

export interface CreatePayrollRequest {
  /** `YYYY-MM` */
  month: string
}

export interface PayPayrollRequest {
  paid_on: string
  reference: string
}
