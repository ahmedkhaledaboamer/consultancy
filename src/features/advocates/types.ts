import type { IsoDate, IsoDateTime, LocalizedText, MatterRef, Money, Person } from '@/lib/types'

export const LICENCE_STATES = ['valid', 'expiring', 'expired'] as const
export type LicenceState = (typeof LICENCE_STATES)[number]

export const FEE_BASES = ['fixed', 'per_hearing', 'per_stage'] as const
export type FeeBasis = (typeof FEE_BASES)[number]

export const PAYMENT_METHODS = ['bank_transfer', 'cheque', 'cash'] as const
export type PaymentMethod = (typeof PAYMENT_METHODS)[number]

export const LANGUAGES = ['ar', 'en', 'fr', 'ur', 'hi'] as const
export type SpokenLanguage = (typeof LANGUAGES)[number]

/** Worked out by the API, so every screen agrees on when a licence counts as expiring. */
export interface Licence {
  state: LicenceState
  expires_on: IsoDate
  days_remaining: number
}

export interface AdvocateRef {
  id: string
  name: LocalizedText
  firm: LocalizedText
  licence: Licence
}

export interface FeeTotals {
  agreed: Money
  paid: Money
  outstanding: Money
}

export interface AdvocateListItem {
  id: string
  name: LocalizedText
  firm: LocalizedText
  /** Null for roles that only deal with fees. */
  licence: Licence | null
  courts: LocalizedText[] | null
  case_count: number | null
  /** Null for roles that do not handle the firm's payments. */
  fees: FeeTotals | null
}

export interface Advocate extends AdvocateListItem {
  /** Null for roles that only deal with fees. */
  profile: {
    licence_number: string
    authority: { id: string; name: LocalizedText }
    court_ids: string[]
    languages: SpokenLanguage[]
    phone: string
    email: string
    address: LocalizedText
  } | null
}

export interface AdvocateInput {
  name_en: string
  name_ar: string
  firm_en: string
  firm_ar: string
  licence_number: string
  authority_id: string
  licence_expires_on: string
  court_ids: string[]
  languages: string[]
  phone: string
  email: string
  address: string
}

export interface AdvocateListFilters {
  search?: string
  licence?: string
  court?: string
  sort?: string
  page?: number
}

export interface AdvocatePayment {
  id: string
  amount: Money
  paid_on: IsoDate
  method: PaymentMethod
  reference: string
  recorded_by: Person
}

export interface AttachedFile {
  id: string
  /** Its page in the documents module. Null for an advocate's own papers. */
  document_id: string | null
  name: string
  /** Bytes */
  size: number
  mime: string
  kind: string
  uploaded_by: Person
  uploaded_at: IsoDateTime
}

export interface FeeAgreementRow {
  id: string
  advocate: { id: string; name: LocalizedText }
  matter: MatterRef
  /** Null when the matter is confidential and the user may not see it. */
  case: { id: string; case_number: string | null } | null
  basis: FeeBasis
  /** The fixed amount or the amount of one hearing. Null when agreed by stage. */
  rate: Money | null
  /** Hearings charged so far. Null unless the fee is per hearing. */
  hearings_charged: number | null
  stages: { level: string; amount: Money }[]
  signed_on: IsoDate
  totals: FeeTotals
  payments: AdvocatePayment[]
  document: AttachedFile | null
}

export interface AgreementInput {
  case_id: string
  basis: string
  rate: string
  stages: { level: string; amount: string }[]
  signed_on: string
  document: File | null
}

export interface PaymentInput {
  amount: string
  paid_on: string
  method: string
  reference: string
}
