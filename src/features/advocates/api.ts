import { api, type Paginated, type Resource } from '@/lib/api-client'
import { withUpload } from '@/features/documents/upload-file'
import type { CaseListItem } from '@/features/cases/types'
import type {
  Advocate, AdvocateInput, AdvocateListFilters, AdvocateListItem, AdvocateRef, AgreementInput, AttachedFile, FeeAgreementRow,
  PaymentInput,
} from './types'

const list = <T>(path: string) => async (signal?: AbortSignal) => (await api.get<Resource<T[]>>(path, { signal })).data

export const advocatesApi = {
  list: (filters: AdvocateListFilters, signal?: AbortSignal) =>
    api.get<Paginated<AdvocateListItem>>('/advocates', { params: { ...filters }, signal }),
  options: list<AdvocateRef>('/advocates/options'),
  get: async (id: string, signal?: AbortSignal) => (await api.get<Resource<Advocate>>(`/advocates/${id}`, { signal })).data,
  save: async (id: string | undefined, input: AdvocateInput) =>
    (id ? await api.put<Resource<Advocate>>(`/advocates/${id}`, input) : await api.post<Resource<Advocate>>('/advocates', input)).data,
  cases: (id: string, signal?: AbortSignal) => list<CaseListItem>(`/advocates/${id}/cases`)(signal),
  agreements: (id: string, signal?: AbortSignal) => list<FeeAgreementRow>(`/advocates/${id}/agreements`)(signal),
  addAgreement: (id: string, input: AgreementInput) =>
    withUpload(input.document, 'document', (document) => api.post<Resource<FeeAgreementRow>>(`/advocates/${id}/agreements`, { ...input, document })),
  addPayment: (agreementId: string, input: PaymentInput, idempotencyKey: string) =>
    api.post<Resource<FeeAgreementRow>>(`/advocate-agreements/${agreementId}/payments`, input, { idempotencyKey }),
  documents: (id: string, signal?: AbortSignal) => list<AttachedFile>(`/advocates/${id}/documents`)(signal),
  addDocument: (id: string, chosen: File) =>
    withUpload(chosen, 'file', (file) => api.post<Resource<AttachedFile>>(`/advocates/${id}/documents`, { file })),
  documentFile: (id: string, fileId: string) => api.file(`/advocates/${id}/documents/${fileId}/file`),
}
