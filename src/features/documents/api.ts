import { api, type Paginated, type Resource } from '@/lib/api-client'
import type {
  DocumentDetail, DocumentFilters, DocumentInput, DocumentRow, DocumentSettings, FolderView, Place, StoredDocumentStatus, TemplateInput,
  TemplatePreview, TemplateSummary, Upload,
} from './types'

const detail = async (answer: Promise<Resource<DocumentDetail>>) => (await answer).data

export const documentsApi = {
  settings: async (signal?: AbortSignal) => (await api.get<Resource<DocumentSettings>>('/documents/settings', { signal })).data,
  folders: async (place: Place, signal?: AbortSignal) =>
    (await api.get<Resource<FolderView>>('/documents/folders', { params: { ...place }, signal })).data,
  addFolder: (input: { name: string; client_id: string; matter_id: string }) => api.post<Resource<{ id: string }>>('/documents/folders', input),
  list: (filters: DocumentFilters, signal?: AbortSignal) => api.get<Paginated<DocumentRow>>('/documents', { params: { ...filters }, signal }),
  get: (id: string, signal?: AbortSignal) => detail(api.get(`/documents/${id}`, { signal })),
  create: (input: DocumentInput) => detail(api.post('/documents', input)),
  update: (id: string, input: DocumentInput) => detail(api.patch(`/documents/${id}`, input)),
  changeStatus: (id: string, status: StoredDocumentStatus) => detail(api.post(`/documents/${id}/status`, { status })),
  addVersion: (id: string, input: { upload_id: string; note: string }) => detail(api.post(`/documents/${id}/versions`, input)),
  restoreVersion: (id: string, number: number) => detail(api.post(`/documents/${id}/versions/${number}/restore`)),
  file: (id: string, number: number, signal?: AbortSignal) => api.file(`/documents/${id}/versions/${number}/file`, signal),
  share: (id: string, shared: boolean) => detail(api.post(`/documents/${id}/share`, { shared })),
  archive: (id: string, reason: string) => detail(api.post(`/documents/${id}/archive`, { reason })),
  unarchive: (id: string) => detail(api.post(`/documents/${id}/unarchive`)),
  templates: async (signal?: AbortSignal) => (await api.get<Resource<TemplateSummary[]>>('/documents/templates', { signal })).data,
  previewTemplate: async (id: string, input: TemplateInput, signal?: AbortSignal) =>
    (await api.post<Resource<TemplatePreview>>(`/documents/templates/${id}/preview`, input, { signal })).data,
  createFromTemplate: (id: string, input: TemplateInput) => detail(api.post(`/documents/templates/${id}/documents`, input)),
}

export const uploadsApi = {
  start: async (file: File, signal?: AbortSignal) =>
    (await api.post<Resource<Upload>>('/uploads', { file_name: file.name, size: file.size }, { signal })).data,
  sendPart: async (id: string, offset: number, part: Blob, signal?: AbortSignal) =>
    (await api.put<Resource<Upload>>(`/uploads/${id}`, part, { params: { offset }, signal })).data,
  cancel: (id: string) => api.delete<void>(`/uploads/${id}`),
}
