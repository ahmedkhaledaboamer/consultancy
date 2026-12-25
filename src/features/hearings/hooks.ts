import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import { useApiMutation } from '@/lib/use-api-mutation'
import { hearingsApi } from './api'
import type { HearingFilters, HearingInput, OutcomeInput } from './types'

export const useHearingList = (filters: HearingFilters) =>
  useQuery({
    queryKey: ['hearings', 'list', filters],
    queryFn: ({ signal }) => hearingsApi.list(filters, signal),
    placeholderData: keepPreviousData,
  })

export const useHearing = (id: string) =>
  useQuery({ queryKey: ['hearings', 'detail', id], queryFn: ({ signal }) => hearingsApi.get(id, signal) })

export const useSaveHearing = (id?: string) => useApiMutation((input: HearingInput) => hearingsApi.save(id, input))
export const useRecordOutcome = (id: string) => useApiMutation((input: OutcomeInput) => hearingsApi.recordOutcome(id, input))
export const useCreateTask = (id: string) => useApiMutation((actionId: string) => hearingsApi.createTask(id, actionId))
/** Looks for people who are already busy. Nothing is saved, so nothing is refreshed. */
export const useFindClashes = () => useMutation({ mutationFn: hearingsApi.clashes })
