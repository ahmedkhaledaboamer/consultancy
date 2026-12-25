import { api, type Paginated, type Resource } from '@/lib/api-client'
import type { PortalDocument, PortalInvoice, PortalInvoiceDetail, PortalMatter, PortalMatterDetail, PortalSummary } from './types'

export interface PortalFilters {
  search?: string
  status?: string
  sort?: string
  page?: number
}

const get = async <T>(path: string, signal?: AbortSignal) => (await api.get<Resource<T>>(path, { signal })).data
const list = <T>(path: string) => (filters: PortalFilters, signal?: AbortSignal) => api.get<Paginated<T>>(path, { params: { ...filters }, signal })

/** The only addresses the portal uses. A client user gets no answer from any other. */
export const portalApi = {
  summary: (signal?: AbortSignal) => get<PortalSummary>('/portal/summary', signal),
  matters: list<PortalMatter>('/portal/matters'),
  matter: (id: string, signal?: AbortSignal) => get<PortalMatterDetail>(`/portal/matters/${id}`, signal),
  documents: list<PortalDocument>('/portal/documents'),
  documentFile: (id: string) => api.file(`/portal/documents/${id}/file`),
  invoices: list<PortalInvoice>('/portal/invoices'),
  invoice: (id: string, signal?: AbortSignal) => get<PortalInvoiceDetail>(`/portal/invoices/${id}`, signal),
}
