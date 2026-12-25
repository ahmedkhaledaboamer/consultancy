import { useQuery } from '@tanstack/react-query'
import { dashboardApi } from './api'

function useWidget<T>(name: string, load: (signal?: AbortSignal) => Promise<T>) {
  return useQuery({ queryKey: ['dashboard', name], queryFn: ({ signal }) => load(signal) })
}

export const useSummary = () => useWidget('summary', dashboardApi.summary)
export const useRevenue = () => useWidget('revenue', dashboardApi.revenue)
export const useHearings = () => useWidget('hearings', dashboardApi.hearings)
export const useDeadlines = () => useWidget('deadlines', dashboardApi.deadlines)
export const useOverdueInvoices = () => useWidget('overdue-invoices', dashboardApi.overdueInvoices)
export const useUnbilledTime = () => useWidget('unbilled-time', dashboardApi.unbilledTime)
