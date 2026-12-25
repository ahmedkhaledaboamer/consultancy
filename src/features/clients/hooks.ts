import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApiMutation } from '@/lib/use-api-mutation'
import { clientsApi, type DuplicateQuery } from './api'
import type { ClientInput, ClientListFilters, ContactInput, KycInput } from './types'

export const useClients = (filters: ClientListFilters) =>
  useQuery({
    queryKey: ['clients', 'list', filters],
    queryFn: ({ signal }) => clientsApi.list(filters, signal),
    placeholderData: keepPreviousData,
  })

export const useClient = (id: string) =>
  useQuery({ queryKey: ['clients', 'detail', id], queryFn: ({ signal }) => clientsApi.get(id, signal) })

export const useClientActivity = (id: string) =>
  useQuery({ queryKey: ['clients', 'activity', id], queryFn: ({ signal }) => clientsApi.activity(id, signal) })

/** People who can be responsible for clients and matters. */
export const useConsultants = () =>
  useQuery({ queryKey: ['consultants'], queryFn: ({ signal }) => clientsApi.consultants(signal) })

const duplicatesQuery = (query: DuplicateQuery) => ({
  queryKey: ['clients', 'duplicates', query],
  queryFn: ({ signal }: { signal: AbortSignal }) => clientsApi.duplicates(query, signal),
})

export const useDuplicates = (query: DuplicateQuery) =>
  useQuery({
    ...duplicatesQuery(query),
    enabled: Boolean(query.name_en || query.name_ar || query.identifier),
    placeholderData: keepPreviousData,
  })

/** Asks once more just before saving, in case the user was faster than the warning. */
export function useFindDuplicates() {
  const client = useQueryClient()
  return (query: DuplicateQuery) => client.fetchQuery(duplicatesQuery(query))
}

export const useSaveClient = (id?: string) =>
  useApiMutation((input: ClientInput) => (id ? clientsApi.update(id, input) : clientsApi.create(input)))
export const useArchiveClient = (id: string) => useApiMutation((reason: string) => clientsApi.archive(id, reason))
export const useRestoreClient = (id: string) => useApiMutation(() => clientsApi.restore(id))
export const useSaveKyc = (id: string) => useApiMutation((input: KycInput) => clientsApi.saveKyc(id, input))
export const useDecideKyc = (id: string) =>
  useApiMutation((input: { decision: 'approved' | 'rejected'; reason: string }) => clientsApi.decideKyc(id, input))
export const useSaveContact = (id: string) =>
  useApiMutation(({ contactId, input }: { contactId?: string; input: ContactInput }) =>
    clientsApi.saveContact(id, contactId, input),
  )
export const useRemoveContact = (id: string) => useApiMutation((contactId: string) => clientsApi.removeContact(id, contactId))
