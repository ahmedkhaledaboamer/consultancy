import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useFinancialMutation } from '@/lib/use-financial-mutation'
import { eInvoicingApi } from './api'
import type { AnswerInput, EInvoiceFilters, SubmissionInput } from './types'

export const useEInvoices = (filters: EInvoiceFilters) =>
  useQuery({ queryKey: ['e-invoices', 'list', filters], queryFn: ({ signal }) => eInvoicingApi.list(filters, signal), placeholderData: keepPreviousData })
export const useEInvoice = (id: string) => useQuery({ queryKey: ['e-invoices', 'one', id], queryFn: ({ signal }) => eInvoicingApi.get(id, signal) })

export const useRecordSent = (id: string) => useFinancialMutation((input: SubmissionInput, key) => eInvoicingApi.recordSent(id, input, key))
export const useRecordAnswer = (id: string) => useFinancialMutation((input: AnswerInput, key) => eInvoicingApi.recordAnswer(id, input, key))
