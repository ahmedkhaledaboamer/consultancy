import { api, type Paginated, type Resource } from '@/lib/api-client'
import type { IsoDate } from '@/lib/types'
import type { AnswerInput, EInvoice, EInvoiceCounts, EInvoiceFilters, EInvoiceItem, SubmissionInput } from './types'

const data = async <T>(answer: Promise<Resource<T>>) => (await answer).data

export type EInvoicePage = Paginated<EInvoiceItem, { counts: EInvoiceCounts; starts_on: IsoDate | null }>

/** These only keep a record. Nothing here sends an invoice to anybody. */
export const eInvoicingApi = {
  list: (filters: EInvoiceFilters, signal?: AbortSignal) => api.get<EInvoicePage>('/e-invoices', { params: { ...filters }, signal }),
  get: (id: string, signal?: AbortSignal) => data(api.get<Resource<EInvoice>>(`/e-invoices/${id}`, { signal })),
  recordSent: (id: string, input: SubmissionInput, idempotencyKey: string) =>
    data(api.post<Resource<EInvoice>>(`/e-invoices/${id}/submissions`, input, { idempotencyKey })),
  recordAnswer: (id: string, input: AnswerInput, idempotencyKey: string) =>
    data(api.post<Resource<EInvoice>>(`/e-invoices/${id}/answer`, input, { idempotencyKey })),
}
