import { api, type Paginated, type Resource } from '@/lib/api-client'
import type {
  Account, AccountingFilters, AccountInput, AccountLedger, EntryInput, EntryPreview, JournalEntry, JournalEntryItem, OfficeExpense, OfficeExpenseInput,
  PeriodOverview, ReportData, ReportName, SupplierInvoice, SupplierInvoiceInput, SupplierPaymentInput,
} from './types'

const data = async <T>(answer: Promise<Resource<T>>) => (await answer).data

/** Changes take the key that keeps a repeated request from counting twice. */
export const accountingApi = {
  accounts: (signal?: AbortSignal) => data(api.get<Resource<Account[]>>('/accounting/accounts', { signal })),
  createAccount: (input: AccountInput) => data(api.post<Resource<Account>>('/accounting/accounts', input)),
  updateAccount: (id: string, input: AccountInput) => data(api.put<Resource<Account>>(`/accounting/accounts/${id}`, input)),
  setAccountStatus: (id: string, active: boolean) => data(api.post<Resource<Account>>(`/accounting/accounts/${id}/status`, { active })),
  removeAccount: (id: string) => api.delete<void>(`/accounting/accounts/${id}`),
  ledger: (id: string, range: { from: string; to: string }, signal?: AbortSignal) =>
    data(api.get<Resource<AccountLedger>>(`/accounting/accounts/${id}/ledger`, { params: range, signal })),

  entries: (filters: AccountingFilters, signal?: AbortSignal) =>
    api.get<Paginated<JournalEntryItem>>('/accounting/entries', { params: { ...filters }, signal }),
  entry: (id: string, signal?: AbortSignal) => data(api.get<Resource<JournalEntry>>(`/accounting/entries/${id}`, { signal })),
  previewEntry: (lines: EntryInput['lines'], signal?: AbortSignal) =>
    data(api.post<Resource<EntryPreview>>('/accounting/entries/preview', { lines }, { signal })),
  createEntry: (input: EntryInput, idempotencyKey: string) => data(api.post<Resource<JournalEntry>>('/accounting/entries', input, { idempotencyKey })),
  updateEntry: (id: string, input: EntryInput, idempotencyKey: string) =>
    data(api.put<Resource<JournalEntry>>(`/accounting/entries/${id}`, input, { idempotencyKey })),
  removeEntry: (id: string) => api.delete<void>(`/accounting/entries/${id}`),
  postEntry: (id: string, idempotencyKey: string) =>
    data(api.post<Resource<JournalEntry>>(`/accounting/entries/${id}/post`, undefined, { idempotencyKey })),
  reverseEntry: (id: string, input: { date: string; reason: string }, idempotencyKey: string) =>
    data(api.post<Resource<JournalEntry>>(`/accounting/entries/${id}/reverse`, input, { idempotencyKey })),

  expenses: (filters: AccountingFilters, signal?: AbortSignal) =>
    api.get<Paginated<OfficeExpense>>('/accounting/expenses', { params: { ...filters }, signal }),
  /** `vat` is only for an invoice whose VAT was rounded in another way. */
  previewExpense: (input: { date: string; net: string; tax_category: string; vat?: string }, signal?: AbortSignal) =>
    data(api.post<Resource<{ tax_rate: string; vat: string; total: string }>>('/accounting/expenses/preview', input, { signal })),
  createExpense: (input: Omit<OfficeExpenseInput, 'receipt'> & { receipt: string | null }, idempotencyKey: string) =>
    data(api.post<Resource<OfficeExpense>>('/accounting/expenses', input, { idempotencyKey })),
  reverseExpense: (id: string, reason: string, idempotencyKey: string) =>
    data(api.post<Resource<OfficeExpense>>(`/accounting/expenses/${id}/reverse`, { reason }, { idempotencyKey })),
  receipt: (id: string) => api.file(`/accounting/expenses/${id}/receipt`),

  supplierInvoices: (filters: AccountingFilters, signal?: AbortSignal) =>
    api.get<Paginated<SupplierInvoice>>('/accounting/supplier-invoices', { params: { ...filters }, signal }),
  saveSupplierInvoice: (id: string | undefined, input: Omit<SupplierInvoiceInput, 'file'> & { file: string | null }, idempotencyKey: string) =>
    id
      ? data(api.put<Resource<SupplierInvoice>>(`/accounting/supplier-invoices/${id}`, input, { idempotencyKey }))
      : data(api.post<Resource<SupplierInvoice>>('/accounting/supplier-invoices', input, { idempotencyKey })),
  paySupplierInvoice: (id: string, input: SupplierPaymentInput, idempotencyKey: string) =>
    data(api.post<Resource<SupplierInvoice>>(`/accounting/supplier-invoices/${id}/payment`, input, { idempotencyKey })),
  refuseSupplierInvoice: (id: string, reason: string, idempotencyKey: string) =>
    data(api.post<Resource<SupplierInvoice>>(`/accounting/supplier-invoices/${id}/refuse`, { reason }, { idempotencyKey })),
  supplierInvoiceFile: (id: string) => api.file(`/accounting/supplier-invoices/${id}/file`),

  periods: (signal?: AbortSignal) => data(api.get<Resource<PeriodOverview>>('/accounting/periods', { signal })),
  closePeriod: (month: string) => data(api.post<Resource<PeriodOverview>>('/accounting/periods/close', { month })),
  reopenPeriod: (month: string, reason: string) => data(api.post<Resource<PeriodOverview>>('/accounting/periods/reopen', { month, reason })),

  report: <N extends ReportName>(name: N, range: { from: string; to: string }, signal?: AbortSignal) =>
    data(api.get<Resource<ReportData[N]>>(`/accounting/reports/${name}`, { params: range, signal })),
}
