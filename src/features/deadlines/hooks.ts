import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import { useApiMutation } from '@/lib/use-api-mutation'
import { deadlinesApi } from './api'
import type { CompletionInput, DatesInput, DeadlineListFilters, RuleInput } from './types'

export const useDeadlineList = (filters: DeadlineListFilters) =>
  useQuery({
    queryKey: ['deadlines', 'list', filters],
    queryFn: ({ signal }) => deadlinesApi.list(filters, signal),
    placeholderData: keepPreviousData,
  })

export const useDeadline = (id: string) =>
  useQuery({ queryKey: ['deadlines', 'detail', id], queryFn: ({ signal }) => deadlinesApi.get(id, signal) })

export const useDeadlinePreview = (caseId: string, triggerOn: string) =>
  useQuery({
    queryKey: ['deadlines', 'preview', caseId, triggerOn],
    queryFn: () => deadlinesApi.preview({ case_id: caseId, trigger_on: triggerOn }),
    enabled: Boolean(caseId) && /^20\d{2}-\d{2}-\d{2}$/.test(triggerOn),
  })

export const useDeadlineRules = () =>
  useQuery({ queryKey: ['deadline-rules'], queryFn: ({ signal }) => deadlinesApi.rules(signal) })

export const useCreateDeadline = () => useApiMutation(deadlinesApi.create)
export const useVerifyDeadline = (id: string) => useApiMutation(() => deadlinesApi.verify(id))
export const useChangeDates = (id: string) => useApiMutation((input: DatesInput) => deadlinesApi.changeDates(id, input))
export const useReassignDeadline = (id: string) => useApiMutation((responsible: string) => deadlinesApi.reassign(id, responsible))
export const useCompleteDeadline = (id: string) => useApiMutation((input: CompletionInput) => deadlinesApi.complete(id, input))
export const useSaveRule = (id?: string) => useApiMutation((input: RuleInput) => deadlinesApi.saveRule(id, input))
/** Asks the API for the due date that follows from another start date. Nothing is saved. */
export const useRecalculate = (id: string) => useMutation({ mutationFn: (startOn: string) => deadlinesApi.recalculate(id, startOn) })
