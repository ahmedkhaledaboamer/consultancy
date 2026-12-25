import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useApiMutation } from '@/lib/use-api-mutation'
import { conflictsApi, type CheckFilters } from './api'
import type { Decision, RunCheckInput } from './types'

export const useConflictChecks = (filters: CheckFilters) =>
  useQuery({
    queryKey: ['conflicts', 'list', filters],
    queryFn: ({ signal }) => conflictsApi.list(filters, signal),
    placeholderData: keepPreviousData,
  })

export const useConflictCheck = (id: string) =>
  useQuery({ queryKey: ['conflicts', 'detail', id], queryFn: ({ signal }) => conflictsApi.get(id, signal) })

export const useRunCheck = () => useApiMutation((input: RunCheckInput) => conflictsApi.run(input))
export const useDecideCheck = (id: string) =>
  useApiMutation((input: { decision: Decision; reason: string }) => conflictsApi.decide(id, input))
