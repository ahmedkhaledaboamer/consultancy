import { api, type Paginated, type Resource } from '@/lib/api-client'
import type { ActivityItem } from '@/lib/types'
import type {
  BoardColumn, Matter, MatterInput, MatterListFilters, MatterListItem, PartyInput, StatusInput,
} from './types'

export const mattersApi = {
  list: (filters: MatterListFilters, signal?: AbortSignal) =>
    api.get<Paginated<MatterListItem>>('/matters', { params: { ...filters }, signal }),
  board: async (filters: MatterListFilters, signal?: AbortSignal) =>
    (await api.get<Resource<BoardColumn[]>>('/matters/board', { params: { ...filters }, signal })).data,
  get: async (id: string, signal?: AbortSignal) => (await api.get<Resource<Matter>>(`/matters/${id}`, { signal })).data,
  create: async (input: { client_id: string }) => (await api.post<Resource<Matter>>('/matters', input)).data,
  update: async (id: string, input: MatterInput) => (await api.patch<Resource<Matter>>(`/matters/${id}`, input)).data,
  changeStatus: async (id: string, input: StatusInput) =>
    (await api.post<Resource<Matter>>(`/matters/${id}/status`, input)).data,
  saveParty: (id: string, partyId: string | undefined, input: PartyInput) =>
    partyId
      ? api.put<Resource<Matter>>(`/matters/${id}/parties/${partyId}`, input)
      : api.post<Resource<Matter>>(`/matters/${id}/parties`, input),
  removeParty: (id: string, partyId: string) => api.delete<void>(`/matters/${id}/parties/${partyId}`),
  activity: async (id: string, signal?: AbortSignal) =>
    (await api.get<Resource<ActivityItem[]>>(`/matters/${id}/activity`, { signal })).data,
}
