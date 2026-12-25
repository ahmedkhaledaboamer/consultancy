import { api, type Paginated, type Resource } from '@/lib/api-client'
import type { Person } from '@/lib/types'
import type { Rate, TimeEntry, TimeFilters, TimeInput, Timer, TimerInput, TimeTotals, WeekView } from './types'

export const timeApi = {
  timer: async (signal?: AbortSignal) => (await api.get<Resource<Timer | null>>('/timer', { signal })).data,
  startTimer: async (input: TimerInput) => (await api.post<Resource<Timer>>('/timer', input)).data,
  stopTimer: async () => (await api.post<Resource<TimeEntry>>('/timer/stop')).data,
  discardTimer: () => api.delete<void>('/timer'),
  week: async (date: string, signal?: AbortSignal) =>
    (await api.get<Resource<WeekView>>('/time-entries/week', { params: { date }, signal })).data,
  rate: async (matter: string, signal?: AbortSignal) =>
    (await api.get<Resource<Rate>>('/time-entries/rate', { params: { matter }, signal })).data,
  people: async (signal?: AbortSignal) => (await api.get<Resource<Person[]>>('/time-entries/people', { signal })).data,
  list: (filters: TimeFilters, signal?: AbortSignal) =>
    api.get<Paginated<TimeEntry, { totals: TimeTotals }>>('/time-entries', { params: { ...filters }, signal }),
  create: async (input: TimeInput) => (await api.post<Resource<TimeEntry>>('/time-entries', input)).data,
  update: async (id: string, input: TimeInput) => (await api.put<Resource<TimeEntry>>(`/time-entries/${id}`, input)).data,
  remove: (id: string) => api.delete<void>(`/time-entries/${id}`),
  submit: async (ids: string[]) => (await api.post<Resource<{ count: number }>>('/time-entries/submit', { ids })).data,
  approve: async (ids: string[]) => (await api.post<Resource<{ count: number }>>('/time-entries/approve', { ids })).data,
  reject: async (id: string, reason: string) => (await api.post<Resource<TimeEntry>>(`/time-entries/${id}/reject`, { reason })).data,
}
