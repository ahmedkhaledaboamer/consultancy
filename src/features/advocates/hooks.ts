import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useApiMutation } from '@/lib/use-api-mutation'
import { useFinancialMutation } from '@/lib/use-financial-mutation'
import { advocatesApi } from './api'
import type { AdvocateInput, AdvocateListFilters, AgreementInput, PaymentInput } from './types'

export const useAdvocates = (filters: AdvocateListFilters) =>
  useQuery({
    queryKey: ['advocates', 'list', filters],
    queryFn: ({ signal }) => advocatesApi.list(filters, signal),
    placeholderData: keepPreviousData,
  })

export const useAdvocateOptions = () =>
  useQuery({ queryKey: ['advocates', 'options'], queryFn: ({ signal }) => advocatesApi.options(signal) })

export const useAdvocate = (id: string) =>
  useQuery({ queryKey: ['advocates', 'detail', id], queryFn: ({ signal }) => advocatesApi.get(id, signal) })

export const useAdvocateCases = (id: string) =>
  useQuery({ queryKey: ['advocates', 'cases', id], queryFn: ({ signal }) => advocatesApi.cases(id, signal) })

export const useAgreements = (id: string) =>
  useQuery({ queryKey: ['advocates', 'agreements', id], queryFn: ({ signal }) => advocatesApi.agreements(id, signal) })

export const useAdvocateDocuments = (id: string) =>
  useQuery({ queryKey: ['advocates', 'documents', id], queryFn: ({ signal }) => advocatesApi.documents(id, signal) })

export const useSaveAdvocate = (id?: string) => useApiMutation((input: AdvocateInput) => advocatesApi.save(id, input))
export const useAddAgreement = (id: string) => useApiMutation((input: AgreementInput) => advocatesApi.addAgreement(id, input))
export const useAddPayment = (agreementId: string) =>
  useFinancialMutation((input: PaymentInput, key) => advocatesApi.addPayment(agreementId, input, key))
export const useAddAdvocateDocument = (id: string) => useApiMutation((file: File) => advocatesApi.addDocument(id, file))
