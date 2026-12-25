import { api, type Paginated, type Resource } from '@/lib/api-client'
import type {
  AgingReport, BillableItem, BillingSettings, BillingSummary, CreditInput, CreditNote, CreditNoteItem, Expense, ExpenseInput, Invoice,
  InvoiceFilters, InvoiceInput, InvoiceItem, LineInput, PaymentInput, Preview, Quotation, QuotationInput, QuotationItem, Receipt,
} from './types'

const data = async <T>(answer: Promise<Resource<T>>) => (await answer).data
const list = <T>(path: string) => (filters: InvoiceFilters, signal?: AbortSignal) => api.get<Paginated<T>>(path, { params: { ...filters }, signal })

export type PreviewInput =
  /** The date of supply decides the tax rate. Without one it is today's. */
  | { matter_id: string; except?: string; supply_date?: string; lines: LineInput[] }
  | { credit_invoice_id: string; lines: CreditInput['lines'] }

/** Changes take the key that keeps a repeated request from counting twice. */
export const billingApi = {
  settings: (signal?: AbortSignal) => data(api.get<Resource<BillingSettings>>('/billing/settings', { signal })),
  summary: (matter: string, signal?: AbortSignal) => data(api.get<Resource<BillingSummary>>('/billing/summary', { params: { matter }, signal })),
  billable: (matter: string, invoice: string, signal?: AbortSignal) =>
    data(api.get<Resource<BillableItem[]>>('/billing/billable', { params: { matter, invoice }, signal })),
  preview: (input: PreviewInput, signal?: AbortSignal) => data(api.post<Resource<Preview>>('/billing/preview', input, { signal })),
  aging: (signal?: AbortSignal) => data(api.get<Resource<AgingReport>>('/billing/aging', { signal })),

  invoices: list<InvoiceItem>('/billing/invoices'),
  invoice: (id: string, signal?: AbortSignal) => data(api.get<Resource<Invoice>>(`/billing/invoices/${id}`, { signal })),
  createInvoice: (input: InvoiceInput, idempotencyKey: string) =>
    data(api.post<Resource<Invoice>>('/billing/invoices', input, { idempotencyKey })),
  updateInvoice: (id: string, input: InvoiceInput, idempotencyKey: string) =>
    data(api.put<Resource<Invoice>>(`/billing/invoices/${id}`, input, { idempotencyKey })),
  issue: (id: string, idempotencyKey: string) =>
    data(api.post<Resource<Invoice>>(`/billing/invoices/${id}/issue`, undefined, { idempotencyKey })),
  cancel: (id: string, reason: string, idempotencyKey: string) =>
    data(api.post<Resource<Invoice>>(`/billing/invoices/${id}/cancel`, { reason }, { idempotencyKey })),
  pay: (id: string, input: PaymentInput, idempotencyKey: string) =>
    data(api.post<Resource<Invoice>>(`/billing/invoices/${id}/payments`, input, { idempotencyKey })),
  credit: (id: string, input: CreditInput, idempotencyKey: string) =>
    data(api.post<Resource<CreditNote>>(`/billing/invoices/${id}/credit-notes`, input, { idempotencyKey })),
  receipt: (id: string, signal?: AbortSignal) => data(api.get<Resource<Receipt>>(`/billing/receipts/${id}`, { signal })),

  creditNotes: list<CreditNoteItem>('/billing/credit-notes'),
  creditNote: (id: string, signal?: AbortSignal) => data(api.get<Resource<CreditNote>>(`/billing/credit-notes/${id}`, { signal })),

  quotations: list<QuotationItem>('/billing/quotations'),
  quotation: (id: string, signal?: AbortSignal) => data(api.get<Resource<Quotation>>(`/billing/quotations/${id}`, { signal })),
  createQuotation: (input: QuotationInput, idempotencyKey: string) =>
    data(api.post<Resource<Quotation>>('/billing/quotations', input, { idempotencyKey })),
  updateQuotation: (id: string, input: QuotationInput, idempotencyKey: string) =>
    data(api.put<Resource<Quotation>>(`/billing/quotations/${id}`, input, { idempotencyKey })),
  sendQuotation: (id: string, idempotencyKey: string) =>
    data(api.post<Resource<Quotation>>(`/billing/quotations/${id}/send`, undefined, { idempotencyKey })),
  decideQuotation: (id: string, decision: 'accepted' | 'declined', idempotencyKey: string) =>
    data(api.post<Resource<Quotation>>(`/billing/quotations/${id}/decision`, { decision }, { idempotencyKey })),
  convertQuotation: (id: string, idempotencyKey: string) =>
    data(api.post<Resource<Invoice>>(`/billing/quotations/${id}/convert`, undefined, { idempotencyKey })),

  expenses: list<Expense>('/billing/expenses'),
  saveExpense: (id: string | undefined, input: ExpenseInput, idempotencyKey: string) =>
    id
      ? data(api.put<Resource<Expense>>(`/billing/expenses/${id}`, input, { idempotencyKey }))
      : data(api.post<Resource<Expense>>('/billing/expenses', input, { idempotencyKey })),
}
