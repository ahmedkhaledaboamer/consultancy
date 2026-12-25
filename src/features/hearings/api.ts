import { api, type Resource } from '@/lib/api-client'
import type { Clash, ClashQuery, Hearing, HearingFilters, HearingInput, HearingListItem, OutcomeInput } from './types'

export const hearingsApi = {
  list: async (filters: HearingFilters, signal?: AbortSignal) =>
    (await api.get<Resource<HearingListItem[]>>('/hearings', { params: { ...filters }, signal })).data,
  get: async (id: string, signal?: AbortSignal) => (await api.get<Resource<Hearing>>(`/hearings/${id}`, { signal })).data,
  save: async (id: string | undefined, input: HearingInput) =>
    (id ? await api.put<Resource<Hearing>>(`/hearings/${id}`, input) : await api.post<Resource<Hearing>>('/hearings', input)).data,
  clashes: async (query: ClashQuery) => (await api.post<Resource<Clash[]>>('/hearings/clashes', query)).data,
  recordOutcome: async (id: string, input: OutcomeInput) =>
    (await api.post<Resource<Hearing>>(`/hearings/${id}/outcome`, input)).data,
  createTask: async (id: string, actionId: string) =>
    (await api.post<Resource<Hearing>>(`/hearings/${id}/actions/${actionId}/task`)).data,
}
