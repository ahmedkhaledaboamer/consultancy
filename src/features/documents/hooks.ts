import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useApiMutation } from '@/lib/use-api-mutation'
import { documentsApi } from './api'
import type { DocumentFilters, DocumentInput, Place, StoredDocumentStatus, TemplateInput } from './types'

export const useDocumentSettings = () =>
  useQuery({ queryKey: ['documents', 'settings'], queryFn: ({ signal }) => documentsApi.settings(signal), staleTime: Infinity })

export const useDocuments = (filters: DocumentFilters, enabled = true) =>
  useQuery({
    queryKey: ['documents', 'list', filters],
    queryFn: ({ signal }) => documentsApi.list(filters, signal),
    placeholderData: keepPreviousData,
    enabled,
  })

export const useFolders = (place: Place) =>
  useQuery({
    queryKey: ['documents', 'folders', place],
    queryFn: ({ signal }) => documentsApi.folders(place, signal),
    placeholderData: keepPreviousData,
  })

export const useDocument = (id: string) =>
  useQuery({ queryKey: ['documents', 'detail', id], queryFn: ({ signal }) => documentsApi.get(id, signal) })

/** The bytes of a version never change, so they are fetched once while the preview is open. */
export const useDocumentFile = (id: string, version: number, enabled: boolean) =>
  useQuery({
    queryKey: ['document-files', id, version],
    queryFn: ({ signal }) => documentsApi.file(id, version, signal),
    staleTime: Infinity,
    gcTime: 60_000,
    retry: false,
    enabled,
  })

export const useTemplates = () =>
  useQuery({ queryKey: ['documents', 'templates'], queryFn: ({ signal }) => documentsApi.templates(signal) })
export const useTemplatePreview = (id: string, input: TemplateInput) =>
  useQuery({
    queryKey: ['documents', 'template', id, input],
    queryFn: ({ signal }) => documentsApi.previewTemplate(id, input, signal),
    placeholderData: keepPreviousData,
    enabled: id !== '',
  })

export const useAddFolder = () => useApiMutation(documentsApi.addFolder)
export const useCreateDocument = () => useApiMutation(documentsApi.create)
export const useCreateFromTemplate = () =>
  useApiMutation(({ id, ...input }: TemplateInput & { id: string }) => documentsApi.createFromTemplate(id, input))
export const useUpdateDocument = (id: string) => useApiMutation((input: DocumentInput) => documentsApi.update(id, input))
export const useDocumentStatus = (id: string) => useApiMutation((status: StoredDocumentStatus) => documentsApi.changeStatus(id, status))
export const useAddVersion = (id: string) => useApiMutation((input: { upload_id: string; note: string }) => documentsApi.addVersion(id, input))
export const useRestoreVersion = (id: string) => useApiMutation((number: number) => documentsApi.restoreVersion(id, number))
export const useShareDocument = (id: string) => useApiMutation((shared: boolean) => documentsApi.share(id, shared))
export const useArchiveDocument = (id: string) => useApiMutation((reason: string) => documentsApi.archive(id, reason))
export const useUnarchiveDocument = (id: string) => useApiMutation(() => documentsApi.unarchive(id))
