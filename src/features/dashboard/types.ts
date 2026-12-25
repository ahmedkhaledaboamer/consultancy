import type { IsoDate, LocalizedText, MatterRef, Money } from '@/lib/types'

/** A figure is null when the role may not see it. */
export interface DashboardSummary {
  scope: 'firm' | 'own'
  active_matters: { count: number; opened_recently: number } | null
  upcoming_hearings: { count: number } | null
  open_deadlines: { count: number; critical: number } | null
  revenue: { amount: Money; change_percent: string | null } | null
  unbilled_time: { hours: string; amount: Money } | null
  overdue_invoices: { count: number; amount: Money } | null
}

export interface RevenueMonth {
  /** `YYYY-MM` */
  month: string
  billed: Money
  collected: Money
}

export interface OverdueInvoice {
  id: string
  client: LocalizedText
  due_on: IsoDate
  days_overdue: number
  balance: Money
}

export interface UnbilledMatter {
  matter: MatterRef
  /** Null when the matter is confidential and the user may not see it. */
  client: LocalizedText | null
  hours: string
  amount: Money
}
