import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApiMutation, useRefreshData } from '@/lib/use-api-mutation'
import { mattersApi } from './api'
import type { BoardColumn, MatterInput, MatterListFilters, PartyInput, StatusInput } from './types'

const boardKey = ['matters', 'board'] as const

export const useMatters = (filters: MatterListFilters) =>
  useQuery({
    queryKey: ['matters', 'list', filters],
    queryFn: ({ signal }) => mattersApi.list(filters, signal),
    placeholderData: keepPreviousData,
  })

export const useBoard = (filters: MatterListFilters) =>
  useQuery({
    queryKey: [...boardKey, filters],
    queryFn: ({ signal }) => mattersApi.board(filters, signal),
    placeholderData: keepPreviousData,
  })

export const useMatter = (id: string) =>
  useQuery({ queryKey: ['matters', 'detail', id], queryFn: ({ signal }) => mattersApi.get(id, signal) })

export const useMatterActivity = (id: string) =>
  useQuery({ queryKey: ['matters', 'activity', id], queryFn: ({ signal }) => mattersApi.activity(id, signal) })

export const useCreateMatter = () => useApiMutation(mattersApi.create)
export const useUpdateMatter = (id: string) => useApiMutation((input: MatterInput) => mattersApi.update(id, input))
export const useSaveParty = (id: string) =>
  useApiMutation(({ partyId, input }: { partyId?: string; input: PartyInput }) => mattersApi.saveParty(id, partyId, input))
export const useRemoveParty = (id: string) => useApiMutation((partyId: string) => mattersApi.removeParty(id, partyId))

function moveCard(columns: BoardColumn[], id: string, status: string): BoardColumn[] {
  const card = columns.flatMap((column) => column.matters).find((matter) => matter.id === id)
  if (!card || card.status === status) return columns
  return columns.map((column) => {
    if (column.status === card.status) {
      return { ...column, total: column.total - 1, matters: column.matters.filter((matter) => matter.id !== id) }
    }
    if (column.status === status) {
      return { ...column, total: column.total + 1, matters: [{ ...card, status: column.status }, ...column.matters] }
    }
    return column
  })
}

/** Moves the card on the board straight away and puts it back when the API refuses. */
export function useChangeStatus() {
  const client = useQueryClient()
  const refresh = useRefreshData()
  return useMutation({
    mutationFn: ({ id, ...input }: StatusInput & { id: string }) => mattersApi.changeStatus(id, input),
    onMutate: async ({ id, status }) => {
      await client.cancelQueries({ queryKey: boardKey })
      const before = client.getQueriesData<BoardColumn[]>({ queryKey: boardKey })
      client.setQueriesData<BoardColumn[]>({ queryKey: boardKey }, (columns) => columns && moveCard(columns, id, status))
      return { before }
    },
    onError: (_error, _input, context) => {
      for (const [key, columns] of context?.before ?? []) client.setQueryData(key, columns)
    },
    onSuccess: () => refresh(),
  })
}
