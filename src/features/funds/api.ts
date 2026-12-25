import type { InvoiceItem } from '@/features/billing/types'
import { api, type Paginated, type Resource } from '@/lib/api-client'
import type { Money } from '@/lib/types'
import type { FundBalance, FundMovement, FundsStatement, FundsSummary, MovementFilters, MovementInput } from './types'

const data = async <T>(answer: Promise<Resource<T>>) => (await answer).data

export interface StatementQuery {
  client: string
  matter?: string
  from?: string
  to?: string
}

export const fundsApi = {
  summary: (signal?: AbortSignal) => data(api.get<Resource<FundsSummary>>('/client-funds/summary', { signal })),
  balances: (filters: MovementFilters, signal?: AbortSignal) =>
    api.get<Paginated<FundBalance>>('/client-funds/balances', { params: { ...filters }, signal }),
  balance: (client: string, signal?: AbortSignal) => data(api.get<Resource<FundBalance>>(`/client-funds/balances/${client}`, { signal })),
  movements: (filters: MovementFilters, signal?: AbortSignal) =>
    api.get<Paginated<FundMovement>>('/client-funds/movements', { params: { ...filters }, signal }),
  payable: (matter: string, signal?: AbortSignal) =>
    data(api.get<Resource<{ available: Money; invoices: InvoiceItem[] }>>('/client-funds/payable', { params: { matter }, signal })),
  statement: (query: StatementQuery, signal?: AbortSignal) =>
    data(api.get<Resource<FundsStatement>>('/client-funds/statement', { params: { ...query }, signal })),
  request: (input: MovementInput, idempotencyKey: string) =>
    data(api.post<Resource<FundMovement>>('/client-funds/movements', input, { idempotencyKey })),
  approve: (id: string, idempotencyKey: string) =>
    data(api.post<Resource<FundMovement>>(`/client-funds/movements/${id}/approve`, undefined, { idempotencyKey })),
  reject: (id: string, reason: string, idempotencyKey: string) =>
    data(api.post<Resource<FundMovement>>(`/client-funds/movements/${id}/reject`, { reason }, { idempotencyKey })),
  reverse: (id: string, reason: string, idempotencyKey: string) =>
    data(api.post<Resource<FundMovement>>(`/client-funds/movements/${id}/reverse`, { reason }, { idempotencyKey })),
}
