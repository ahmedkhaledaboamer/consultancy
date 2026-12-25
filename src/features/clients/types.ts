import type { Emirate } from '@/lib/countries'
import type { IsoDate, IsoDateTime, LocalizedText, Person } from '@/lib/types'

export const CLIENT_TYPES = ['individual', 'company'] as const
export type ClientType = (typeof CLIENT_TYPES)[number]

export const CLIENT_STATUSES = ['active', 'archived'] as const
export type ClientStatus = (typeof CLIENT_STATUSES)[number]

export const RISK_LEVELS = ['low', 'medium', 'high'] as const
export type RiskLevel = (typeof RISK_LEVELS)[number]

/** "expired" is worked out by the API: approved once, but a required document has since expired. */
export const KYC_STATUSES = ['pending', 'approved', 'rejected', 'expired'] as const
export type KycStatus = (typeof KYC_STATUSES)[number]

export const SCREENING_STATUSES = ['not_started', 'in_progress', 'clear', 'potential_match'] as const
export type ScreeningStatus = (typeof SCREENING_STATUSES)[number]

export const ID_TYPES = ['emirates_id', 'passport'] as const
export type IdType = (typeof ID_TYPES)[number]

export const LICENCE_AUTHORITIES = ['det', 'difc', 'dmcc', 'jafza', 'dafza', 'dda', 'adgm', 'other'] as const
export type LicenceAuthority = (typeof LICENCE_AUTHORITIES)[number]

export const CLIENT_SOURCES = ['referral', 'website', 'existing_client', 'event', 'other'] as const
export type ClientSource = (typeof CLIENT_SOURCES)[number]

export const KYC_DOCUMENTS = [
  'id_document', 'proof_of_address', 'source_of_funds', 'trade_licence', 'memorandum', 'signatory_id', 'owner_ids',
  'vat_certificate',
] as const
export type KycDocumentKey = (typeof KYC_DOCUMENTS)[number]

export interface ClientListItem {
  id: string
  type: ClientType
  name: LocalizedText
  status: ClientStatus
  risk: RiskLevel | null
  kyc_status: KycStatus
  consultant: Person
  phone: string
  email: string
  open_matters: number
  created_on: IsoDate
}

export interface BeneficialOwner {
  name: LocalizedText
  /** Decimal string such as "51.00". */
  percent: string
}

export interface IndividualDetails {
  /** ISO 3166 country code. */
  nationality: string
  id_type: IdType
  id_number: string
  id_expires_on: IsoDate
  /** Buys our services for a business of their own, so they get e-invoices like a company. */
  in_business: boolean
  trn: string | null
}

export interface CompanyDetails {
  licence_number: string
  licence_authority: LicenceAuthority
  licence_expires_on: IsoDate
  trn: string | null
  signatory: LocalizedText
  owners: BeneficialOwner[]
}

export interface Contact {
  id: string
  name: LocalizedText
  position: LocalizedText
  phone: string
  email: string
  primary: boolean
}

export interface KycDocument {
  key: KycDocumentKey
  required: boolean
  received_on: IsoDate | null
  expires_on: IsoDate | null
  /** The expiry date comes from the client's own details, so it is not edited here. */
  expiry_from_client: boolean
  state: 'missing' | 'valid' | 'expiring' | 'expired'
  /** Counted by the API. */
  days_remaining: number | null
}

export interface KycDecision {
  id: string
  decision: 'approved' | 'rejected'
  reason: LocalizedText
  by: Person
  created_at: IsoDateTime
}

export interface Kyc {
  status: KycStatus
  risk: RiskLevel | null
  pep: boolean
  screening: ScreeningStatus
  screened_on: IsoDate | null
  documents: KycDocument[]
  /** What still prevents approval, in the API's words. */
  approval_blockers: LocalizedText[]
  decisions: KycDecision[]
}

export interface Client extends ClientListItem {
  /** Building, office and street. Old records may have the whole address here. */
  address: LocalizedText
  city: LocalizedText
  /** Null outside the UAE. */
  emirate: Emirate | null
  /** State or province outside the UAE. */
  region: LocalizedText
  /** ISO 3166 country code. */
  country: string
  /** The ten digits of the client on the e-invoicing network. Null while the client has not joined. */
  participant_id: string | null
  preferred_language: 'en' | 'ar'
  source: ClientSource
  individual: IndividualDetails | null
  company: CompanyDetails | null
  contacts: Contact[]
  kyc: Kyc
  archived: { reason: LocalizedText; on: IsoDate } | null
}

export interface DuplicateClient {
  id: string
  name: LocalizedText
  status: ClientStatus
  matched_on: 'name' | 'identifier'
}

export interface ClientListFilters {
  search?: string
  type?: string
  status?: string
  risk?: string
  consultant?: string
  sort?: string
  page?: number
  per_page?: number
}

/** Body of a create or update request. */
export interface ClientInput {
  type: ClientType
  name_en: string
  name_ar: string
  consultant_id: string
  phone: string
  email: string
  address: string
  city: string
  /** Needed for an address in the UAE. */
  emirate: string
  region: string
  country: string
  participant_id: string
  preferred_language: 'en' | 'ar'
  source: ClientSource
  nationality?: string
  id_type?: IdType
  id_number?: string
  id_expires_on?: IsoDate
  in_business?: boolean
  licence_number?: string
  licence_authority?: LicenceAuthority
  licence_expires_on?: IsoDate
  trn?: string
  signatory_en?: string
  signatory_ar?: string
  owners?: { name_en: string; name_ar: string; percent: string }[]
}

export interface ContactInput {
  name_en: string
  name_ar: string
  position: string
  phone: string
  email: string
  primary: boolean
}

export interface KycInput {
  risk: RiskLevel | null
  pep: boolean
  screening: ScreeningStatus
  documents: { key: KycDocumentKey; received: boolean; expires_on: IsoDate | null }[]
}
