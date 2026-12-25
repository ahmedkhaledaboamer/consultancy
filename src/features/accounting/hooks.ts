import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useApiMutation } from '@/lib/use-api-mutation'
import { useFinancialMutation } from '@/lib/use-financial-mutation'
import { withUpload } from '@/features/documents/upload-file'
import { accountingApi } from './api'
import type {
  AccountingFilters, AccountInput, EntryInput, OfficeExpenseInput, ReportName, SupplierInvoiceInput, SupplierPaymentInput,
} from './types'

type Range = { from: string; to: string }

export const useAccounts = () => useQuery({ queryKey: ['accounting', 'accounts'], queryFn: ({ signal }) => accountingApi.accounts(signal) })
export const useLedger = (id: string, range: Range) =>
  useQuery({
    queryKey: ['accounting', 'ledger', id, range], queryFn: ({ signal }) => accountingApi.ledger(id, range, signal), placeholderData: keepPreviousData,
  })
export const useEntries = (filters: AccountingFilters) =>
  useQuery({
    queryKey: ['accounting', 'entries', filters], queryFn: ({ signal }) => accountingApi.entries(filters, signal), placeholderData: keepPreviousData,
  })
export const useEntry = (id: string) =>
  useQuery({ queryKey: ['accounting', 'entry', id], queryFn: ({ signal }) => accountingApi.entry(id, signal), enabled: id !== '' })
/** Totals always come from here. The UI never adds amounts up. */
export const useEntryPreview = (lines: EntryInput['lines']) =>
  useQuery({
    queryKey: ['accounting', 'entry-preview', lines], queryFn: ({ signal }) => accountingApi.previewEntry(lines, signal), placeholderData: keepPreviousData,
    retry: false,
  })
export const useOfficeExpenses = (filters: AccountingFilters) =>
  useQuery({
    queryKey: ['accounting', 'expenses', filters], queryFn: ({ signal }) => accountingApi.expenses(filters, signal), placeholderData: keepPreviousData,
  })
export const useExpensePreview = (input: { date: string; net: string; tax_category: string; vat?: string }, enabled: boolean) =>
  useQuery({
    queryKey: ['accounting', 'expense-preview', input], queryFn: ({ signal }) => accountingApi.previewExpense(input, signal), enabled, retry: false,
    placeholderData: keepPreviousData,
  })
export const useSupplierInvoices = (filters: AccountingFilters) =>
  useQuery({
    queryKey: ['accounting', 'supplier-invoices', filters], queryFn: ({ signal }) => accountingApi.supplierInvoices(filters, signal),
    placeholderData: keepPreviousData,
  })
export const usePeriods = () => useQuery({ queryKey: ['accounting', 'periods'], queryFn: ({ signal }) => accountingApi.periods(signal) })
export const useReport = <N extends ReportName>(name: N, range: Range) =>
  useQuery({ queryKey: ['accounting', 'report', name, range], queryFn: ({ signal }) => accountingApi.report(name, range, signal) })

export const useSaveAccount = (id?: string) =>
  useApiMutation((input: AccountInput) => (id ? accountingApi.updateAccount(id, input) : accountingApi.createAccount(input)))
export const useAccountStatus = () => useApiMutation(({ id, active }: { id: string; active: boolean }) => accountingApi.setAccountStatus(id, active))
export const useRemoveAccount = () => useApiMutation(accountingApi.removeAccount)
export const useSaveEntry = (id?: string) =>
  useFinancialMutation((input: EntryInput, key) => (id ? accountingApi.updateEntry(id, input, key) : accountingApi.createEntry(input, key)))
export const usePostEntry = (id: string) => useFinancialMutation((_: void, key) => accountingApi.postEntry(id, key))
export const useReverseEntry = (id: string) =>
  useFinancialMutation((input: { date: string; reason: string }, key) => accountingApi.reverseEntry(id, input, key))
export const useRemoveEntry = () => useApiMutation(accountingApi.removeEntry)
export const useCreateExpense = () =>
  useFinancialMutation(({ receipt, ...input }: OfficeExpenseInput, key) =>
    withUpload(receipt, 'receipt', (upload) => accountingApi.createExpense({ ...input, receipt: upload }, key)))
export const useReverseExpense = (id: string) => useFinancialMutation((reason: string, key) => accountingApi.reverseExpense(id, reason, key))
export const useSaveSupplierInvoice = (id?: string) =>
  useFinancialMutation(({ file, ...input }: SupplierInvoiceInput, key) =>
    withUpload(file, 'file', (upload) => accountingApi.saveSupplierInvoice(id, { ...input, file: upload }, key)))
export const usePaySupplierInvoice = (id: string) =>
  useFinancialMutation((input: SupplierPaymentInput, key) => accountingApi.paySupplierInvoice(id, input, key))
export const useRefuseSupplierInvoice = (id: string) =>
  useFinancialMutation((reason: string, key) => accountingApi.refuseSupplierInvoice(id, reason, key))
export const useClosePeriod = () => useApiMutation(accountingApi.closePeriod)
export const useReopenPeriod = () =>
  useApiMutation(({ month, reason }: { month: string; reason: string }) => accountingApi.reopenPeriod(month, reason))
