import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { portalApi, type PortalFilters } from './api'

export const usePortalSummary = () => useQuery({ queryKey: ['portal', 'summary'], queryFn: ({ signal }) => portalApi.summary(signal) })

const page = <T,>(name: string, load: (filters: PortalFilters, signal?: AbortSignal) => Promise<T>) =>
  function usePage(filters: PortalFilters) {
    return useQuery({ queryKey: ['portal', name, filters], queryFn: ({ signal }) => load(filters, signal), placeholderData: keepPreviousData })
  }
export const usePortalMatters = page('matters', portalApi.matters)
export const usePortalDocuments = page('documents', portalApi.documents)
export const usePortalInvoices = page('invoices', portalApi.invoices)

export const usePortalMatter = (id: string) =>
  useQuery({ queryKey: ['portal', 'matter', id], queryFn: ({ signal }) => portalApi.matter(id, signal) })
export const usePortalInvoice = (id: string) =>
  useQuery({ queryKey: ['portal', 'invoice', id], queryFn: ({ signal }) => portalApi.invoice(id, signal) })
/** Kept only while it is on screen. */
export const usePortalDocumentFile = (id: string) =>
  useQuery({ queryKey: ['portal', 'document-file', id], queryFn: () => portalApi.documentFile(id), staleTime: Infinity, gcTime: 0 })
