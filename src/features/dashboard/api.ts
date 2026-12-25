import { api, type Resource } from '@/lib/api-client'
import type { DeadlineListItem } from '@/features/deadlines/types'
import type { HearingListItem } from '@/features/hearings/types'
import type { DashboardSummary, OverdueInvoice, RevenueMonth, UnbilledMatter } from './types'

const get = <T>(path: string) => async (signal?: AbortSignal): Promise<T> =>
  (await api.get<Resource<T>>(`/dashboard/${path}`, { signal })).data

export const dashboardApi = {
  summary: get<DashboardSummary>('summary'),
  revenue: get<RevenueMonth[]>('revenue'),
  hearings: get<HearingListItem[]>('hearings'),
  deadlines: get<DeadlineListItem[]>('deadlines'),
  overdueInvoices: get<OverdueInvoice[]>('overdue-invoices'),
  unbilledTime: get<UnbilledMatter[]>('unbilled-time'),
}
