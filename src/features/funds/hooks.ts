import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useFinancialMutation } from '@/lib/use-financial-mutation'
import { fundsApi, type StatementQuery } from './api'
import type { MovementFilters, MovementInput } from './types'

export const useFundsSummary = () => useQuery({ queryKey: ['funds', 'summary'], queryFn: ({ signal }) => fundsApi.summary(signal) })
export const useBalances = (filters: MovementFilters) =>
  useQuery({
    queryKey: ['funds', 'balances', filters],
    queryFn: ({ signal }) => fundsApi.balances(filters, signal),
    placeholderData: keepPreviousData,
  })
export const useClientBalance = (client: string) =>
  useQuery({ queryKey: ['funds', 'balance', client], queryFn: ({ signal }) => fundsApi.balance(client, signal) })
export const useMovements = (filters: MovementFilters) =>
  useQuery({
    queryKey: ['funds', 'movements', filters],
    queryFn: ({ signal }) => fundsApi.movements(filters, signal),
    placeholderData: keepPreviousData,
  })
export const usePayable = (matter: string) =>
  useQuery({ queryKey: ['funds', 'payable', matter], queryFn: ({ signal }) => fundsApi.payable(matter, signal), enabled: matter !== '' })
export const useStatement = (query: StatementQuery) =>
  useQuery({
    queryKey: ['funds', 'statement', query],
    queryFn: ({ signal }) => fundsApi.statement(query, signal),
    placeholderData: keepPreviousData,
  })

export const useRequestMovement = () => useFinancialMutation((input: MovementInput, key) => fundsApi.request(input, key))
export const useApproveMovement = () => useFinancialMutation((id: string, key) => fundsApi.approve(id, key))
export const useRejectMovement = () =>
  useFinancialMutation(({ id, reason }: { id: string; reason: string }, key) => fundsApi.reject(id, reason, key))
export const useReverseMovement = () =>
  useFinancialMutation(({ id, reason }: { id: string; reason: string }, key) => fundsApi.reverse(id, reason, key))
