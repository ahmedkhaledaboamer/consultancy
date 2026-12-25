import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useFinancialMutation } from '@/lib/use-financial-mutation'
import { billingApi, type PreviewInput } from './api'
import type { CreditInput, ExpenseInput, InvoiceFilters, InvoiceInput, PaymentInput, QuotationInput } from './types'

export const useBillingSettings = () =>
  useQuery({ queryKey: ['billing', 'settings'], queryFn: ({ signal }) => billingApi.settings(signal), staleTime: Infinity })
/** The whole firm, or one matter. */
export const useBillingSummary = (matter = '') =>
  useQuery({ queryKey: ['billing', 'summary', matter], queryFn: ({ signal }) => billingApi.summary(matter, signal) })
export const useBillable = (matter: string, invoice = '') =>
  useQuery({
    queryKey: ['billing', 'billable', matter, invoice],
    queryFn: ({ signal }) => billingApi.billable(matter, invoice, signal),
    enabled: matter !== '',
  })
/** Totals always come from here. The UI never adds amounts up. */
export const usePreview = (input: PreviewInput, enabled: boolean) =>
  useQuery({
    queryKey: ['billing', 'preview', input],
    queryFn: ({ signal }) => billingApi.preview(input, signal),
    placeholderData: keepPreviousData,
    enabled,
    retry: false,
    staleTime: 0,
  })
export const useAging = () => useQuery({ queryKey: ['billing', 'aging'], queryFn: ({ signal }) => billingApi.aging(signal) })

const page = <T,>(name: string, load: (filters: InvoiceFilters, signal?: AbortSignal) => Promise<T>) =>
  function usePage(filters: InvoiceFilters) {
    return useQuery({
      queryKey: ['billing', name, filters],
      queryFn: ({ signal }) => load(filters, signal),
      placeholderData: keepPreviousData,
    })
  }
export const useInvoices = page('invoices', billingApi.invoices)
export const useQuotations = page('quotations', billingApi.quotations)
export const useCreditNotes = page('credit-notes', billingApi.creditNotes)
export const useExpenses = page('expenses', billingApi.expenses)

export const useInvoice = (id: string) =>
  useQuery({ queryKey: ['billing', 'invoice', id], queryFn: ({ signal }) => billingApi.invoice(id, signal) })
export const useCreditNote = (id: string) =>
  useQuery({ queryKey: ['billing', 'credit-note', id], queryFn: ({ signal }) => billingApi.creditNote(id, signal) })
export const useReceipt = (id: string) =>
  useQuery({ queryKey: ['billing', 'receipt', id], queryFn: ({ signal }) => billingApi.receipt(id, signal) })
export const useQuotation = (id: string) =>
  useQuery({ queryKey: ['billing', 'quotation', id], queryFn: ({ signal }) => billingApi.quotation(id, signal) })

export const useSaveInvoice = (id?: string) =>
  useFinancialMutation((input: InvoiceInput, key) => (id ? billingApi.updateInvoice(id, input, key) : billingApi.createInvoice(input, key)))
export const useIssueInvoice = (id: string) => useFinancialMutation((_: void, key) => billingApi.issue(id, key))
export const useCancelInvoice = (id: string) => useFinancialMutation((reason: string, key) => billingApi.cancel(id, reason, key))
export const useRecordPayment = (id: string) => useFinancialMutation((input: PaymentInput, key) => billingApi.pay(id, input, key))
export const useCreditInvoice = (id: string) => useFinancialMutation((input: CreditInput, key) => billingApi.credit(id, input, key))
export const useSaveQuotation = (id?: string) =>
  useFinancialMutation((input: QuotationInput, key) => (id ? billingApi.updateQuotation(id, input, key) : billingApi.createQuotation(input, key)))
export const useSendQuotation = (id: string) => useFinancialMutation((_: void, key) => billingApi.sendQuotation(id, key))
export const useDecideQuotation = (id: string) =>
  useFinancialMutation((decision: 'accepted' | 'declined', key) => billingApi.decideQuotation(id, decision, key))
export const useConvertQuotation = (id: string) => useFinancialMutation((_: void, key) => billingApi.convertQuotation(id, key))
export const useSaveExpense = (id?: string) => useFinancialMutation((input: ExpenseInput, key) => billingApi.saveExpense(id, input, key))
