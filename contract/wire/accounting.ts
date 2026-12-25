import type {
  BalanceSheet, EntryLineInput, OfficeExpenseInput, ProfitLoss, Reconciliation, SupplierInvoiceInput, TrialBalance, VatSummary,
} from '@/features/accounting/types'
import type { Money } from '@/lib/types'

export interface AccountStatusRequest {
  active: boolean
}

export interface EntryPreviewRequest {
  lines: EntryLineInput[]
}

export interface ReverseEntryRequest {
  date: string
  reason: string
}

export interface ExpensePreviewRequest {
  date: string
  net: string
  tax_category: string
  /** What the invoice says, when the supplier rounded in another way. */
  vat?: string
}

export interface ExpensePreview {
  /** Percent, such as "5.00". */
  tax_rate: string
  vat: Money
  total: Money
}

/** The form with the file replaced by the id of its upload. */
export type OfficeExpenseRequest = Omit<OfficeExpenseInput, 'receipt'> & { receipt: string | null }

/** The form with the file replaced by the id of its upload. */
export type SupplierInvoiceRequest = Omit<SupplierInvoiceInput, 'file'> & { file: string | null }

export interface ClosePeriodRequest {
  /** `YYYY-MM` */
  month: string
}

export interface ReopenPeriodRequest {
  /** `YYYY-MM` */
  month: string
  reason: string
}

/** The type follows from the name in the address, in the order of its values there. */
export type Report = TrialBalance | ProfitLoss | BalanceSheet | VatSummary | Reconciliation
