import { withUpload } from '@/features/documents/upload-file'
import { api, type Paginated, type Resource } from '@/lib/api-client'
import type {
  CompletionInput, DatesInput, Deadline, DeadlineInput, DeadlineListFilters, DeadlineListItem, DeadlineRule, DeadlineSuggestion,
  RuleInput,
} from './types'

export const deadlinesApi = {
  list: (filters: DeadlineListFilters, signal?: AbortSignal) =>
    api.get<Paginated<DeadlineListItem>>('/deadlines', { params: { ...filters }, signal }),
  get: async (id: string, signal?: AbortSignal) => (await api.get<Resource<Deadline>>(`/deadlines/${id}`, { signal })).data,
  /** What each rule would give for an event on this date. Nothing is saved. */
  preview: async (query: { case_id: string; trigger_on: string }) =>
    (await api.post<Resource<DeadlineSuggestion[]>>('/deadlines/preview', query)).data,
  create: async (input: DeadlineInput) => (await api.post<Resource<Deadline>>('/deadlines', input)).data,
  verify: (id: string) => api.post<Resource<Deadline>>(`/deadlines/${id}/verify`),
  recalculate: async (id: string, start_on: string) =>
    (await api.post<Resource<{ start_on: string; due_on: string }>>(`/deadlines/${id}/recalculate`, { start_on })).data,
  changeDates: (id: string, input: DatesInput) => api.post<Resource<Deadline>>(`/deadlines/${id}/dates`, input),
  reassign: (id: string, responsible_id: string) => api.post<Resource<Deadline>>(`/deadlines/${id}/responsible`, { responsible_id }),
  complete: (id: string, input: CompletionInput) =>
    withUpload(input.proof, 'proof', (proof) => api.post<Resource<Deadline>>(`/deadlines/${id}/complete`, { ...input, proof })),
  rules: async (signal?: AbortSignal) => (await api.get<Resource<DeadlineRule[]>>('/deadline-rules', { signal })).data,
  saveRule: (id: string | undefined, input: RuleInput) =>
    id ? api.put<Resource<DeadlineRule>>(`/deadline-rules/${id}`, input) : api.post<Resource<DeadlineRule>>('/deadline-rules', input),
}
