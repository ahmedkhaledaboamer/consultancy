import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useApiMutation } from '@/lib/use-api-mutation'
import { casesApi } from './api'
import type { CaseInput, CaseListFilters, CaseStatusInput, JudgmentInput, LevelInput } from './types'

/** Courts, circuits, case types and the other lists of the court forms. */
export const useCourtOptions = () =>
  useQuery({ queryKey: ['court-options'], queryFn: ({ signal }) => casesApi.options(signal), staleTime: Infinity })

export const useCases = (filters: CaseListFilters) =>
  useQuery({
    queryKey: ['cases', 'list', filters],
    queryFn: ({ signal }) => casesApi.list(filters, signal),
    placeholderData: keepPreviousData,
  })

export const useCaseMatters = () => useQuery({ queryKey: ['cases', 'matters'], queryFn: ({ signal }) => casesApi.matters(signal) })
export const useCase = (id: string) =>
  useQuery({ queryKey: ['cases', 'detail', id], queryFn: ({ signal }) => casesApi.get(id, signal) })
export const useJudgments = (id: string) =>
  useQuery({ queryKey: ['cases', 'judgments', id], queryFn: ({ signal }) => casesApi.judgments(id, signal) })
export const useCaseAgreements = (id: string) =>
  useQuery({ queryKey: ['cases', 'agreements', id], queryFn: ({ signal }) => casesApi.agreements(id, signal) })
export const useCaseDocuments = (id: string) =>
  useQuery({ queryKey: ['cases', 'documents', id], queryFn: ({ signal }) => casesApi.documents(id, signal) })
export const useCaseActivity = (id: string) =>
  useQuery({ queryKey: ['cases', 'activity', id], queryFn: ({ signal }) => casesApi.activity(id, signal) })

export const useSaveCase = (id?: string) => useApiMutation((input: CaseInput) => casesApi.save(id, input))
export const useAssignAdvocate = (id: string) => useApiMutation((advocateId: string) => casesApi.assignAdvocate(id, advocateId))
export const useChangeCaseStatus = (id: string) => useApiMutation((input: CaseStatusInput) => casesApi.changeStatus(id, input))
export const useAddLevel = (id: string) => useApiMutation((input: LevelInput) => casesApi.addLevel(id, input))
export const useAddJudgment = (id: string) => useApiMutation((input: JudgmentInput) => casesApi.addJudgment(id, input))
export const useReviewSuggestions = (id: string) =>
  useApiMutation(({ judgmentId, ruleIds }: { judgmentId: string; ruleIds: string[] }) =>
    casesApi.reviewSuggestions(id, judgmentId, ruleIds),
  )
export const useAddCaseDocument = (id: string) => useApiMutation((file: File) => casesApi.addDocument(id, file))
