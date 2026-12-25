import { api, type Paginated, type Resource } from '@/lib/api-client'
import type { ActivityItem, LocalizedText } from '@/lib/types'
import type {
  Client, ClientInput, ClientListFilters, ClientListItem, Contact, ContactInput, DuplicateClient, KycInput,
} from './types'

export interface Consultant {
  id: string
  name: LocalizedText
  title: LocalizedText
}

export interface DuplicateQuery {
  name_en: string
  name_ar: string
  identifier: string
  except?: string
}

export const clientsApi = {
  list: (filters: ClientListFilters, signal?: AbortSignal) =>
    api.get<Paginated<ClientListItem>>('/clients', { params: { ...filters }, signal }),
  get: async (id: string, signal?: AbortSignal) => (await api.get<Resource<Client>>(`/clients/${id}`, { signal })).data,
  duplicates: async (query: DuplicateQuery, signal?: AbortSignal) =>
    (await api.get<Resource<DuplicateClient[]>>('/clients/duplicates', { params: { ...query }, signal })).data,
  create: async (input: ClientInput) => (await api.post<Resource<Client>>('/clients', input)).data,
  update: async (id: string, input: ClientInput) => (await api.put<Resource<Client>>(`/clients/${id}`, input)).data,
  archive: (id: string, reason: string) => api.post<Resource<Client>>(`/clients/${id}/archive`, { reason }),
  restore: (id: string) => api.post<Resource<Client>>(`/clients/${id}/restore`),
  saveKyc: async (id: string, input: KycInput) => (await api.put<Resource<Client>>(`/clients/${id}/kyc`, input)).data,
  decideKyc: (id: string, input: { decision: 'approved' | 'rejected'; reason: string }) =>
    api.post<Resource<Client>>(`/clients/${id}/kyc/decision`, input),
  saveContact: (id: string, contactId: string | undefined, input: ContactInput) =>
    contactId
      ? api.put<Resource<Contact>>(`/clients/${id}/contacts/${contactId}`, input)
      : api.post<Resource<Contact>>(`/clients/${id}/contacts`, input),
  removeContact: (id: string, contactId: string) => api.delete<void>(`/clients/${id}/contacts/${contactId}`),
  activity: async (id: string, signal?: AbortSignal) =>
    (await api.get<Resource<ActivityItem[]>>(`/clients/${id}/activity`, { signal })).data,
  consultants: async (signal?: AbortSignal) => (await api.get<Resource<Consultant[]>>('/consultants', { signal })).data,
}
