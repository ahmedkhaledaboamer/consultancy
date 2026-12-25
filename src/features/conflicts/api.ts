import { api, type Paginated, type Resource } from '@/lib/api-client'
import type { ConflictCheck, ConflictCheckListItem, Decision, RunCheckInput } from './types'

export interface CheckFilters {
  search?: string
  status?: string
  matter?: string
  page?: number
}

export const conflictsApi = {
  list: (filters: CheckFilters, signal?: AbortSignal) =>
    api.get<Paginated<ConflictCheckListItem>>('/conflict-checks', { params: { ...filters }, signal }),
  get: async (id: string, signal?: AbortSignal) =>
    (await api.get<Resource<ConflictCheck>>(`/conflict-checks/${id}`, { signal })).data,
  run: async (input: RunCheckInput) => (await api.post<Resource<ConflictCheck>>('/conflict-checks', input)).data,
  decide: async (id: string, input: { decision: Decision; reason: string }) =>
    (await api.post<Resource<ConflictCheck>>(`/conflict-checks/${id}/decision`, input)).data,
}
