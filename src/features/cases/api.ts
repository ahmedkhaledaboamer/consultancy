import type { AttachedFile, FeeAgreementRow } from '@/features/advocates/types'
import { withUpload } from '@/features/documents/upload-file'
import { api, type Paginated, type Resource } from '@/lib/api-client'
import type { ActivityItem } from '@/lib/types'
import type {
  CaseInput, CaseListFilters, CaseListItem, CaseMatterOption, CaseStatusInput, CourtCase, CourtOptions, Judgment, JudgmentInput,
  LevelInput,
} from './types'

const read = async <T>(path: string, signal?: AbortSignal) => (await api.get<Resource<T>>(path, { signal })).data

export const casesApi = {
  options: (signal?: AbortSignal) => read<CourtOptions>('/court-options', signal),
  list: (filters: CaseListFilters, signal?: AbortSignal) => api.get<Paginated<CaseListItem>>('/cases', { params: { ...filters }, signal }),
  matters: (signal?: AbortSignal) => read<CaseMatterOption[]>('/cases/matters', signal),
  get: (id: string, signal?: AbortSignal) => read<CourtCase>(`/cases/${id}`, signal),
  save: async (id: string | undefined, input: CaseInput) =>
    (id ? await api.patch<Resource<CourtCase>>(`/cases/${id}`, input) : await api.post<Resource<CourtCase>>('/cases', input)).data,
  assignAdvocate: (id: string, advocate_id: string) => api.put<Resource<CourtCase>>(`/cases/${id}/advocate`, { advocate_id }),
  changeStatus: (id: string, input: CaseStatusInput) => api.post<Resource<CourtCase>>(`/cases/${id}/status`, input),
  addLevel: (id: string, input: LevelInput) => api.post<Resource<CourtCase>>(`/cases/${id}/levels`, input),
  judgments: (id: string, signal?: AbortSignal) => read<Judgment[]>(`/cases/${id}/judgments`, signal),
  addJudgment: async (id: string, input: JudgmentInput) =>
    (await withUpload(input.document, 'document', (document) => api.post<Resource<Judgment>>(`/cases/${id}/judgments`, { ...input, document }))).data,
  /** Rules whose deadlines to add. An empty list means none of the suggestions applies. */
  reviewSuggestions: (id: string, judgmentId: string, rule_ids: string[]) =>
    api.post(`/cases/${id}/judgments/${judgmentId}/deadlines`, { rule_ids }),
  agreements: (id: string, signal?: AbortSignal) => read<FeeAgreementRow[]>(`/cases/${id}/agreements`, signal),
  documents: (id: string, signal?: AbortSignal) => read<AttachedFile[]>(`/cases/${id}/documents`, signal),
  addDocument: (id: string, chosen: File) =>
    withUpload(chosen, 'file', (file) => api.post<Resource<AttachedFile>>(`/cases/${id}/documents`, { file })),
  activity: (id: string, signal?: AbortSignal) => read<ActivityItem[]>(`/cases/${id}/activity`, signal),
}
