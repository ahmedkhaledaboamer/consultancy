import type {
  ClientSource, ClientType, CompanyDetails, Contact, IndividualDetails, KycDocumentKey, KycStatus, RiskLevel,
  ScreeningStatus,
} from '@/features/clients/types'
import type { CheckStatus, CheckTerm, Decision as ConflictDecision, MatchRole } from '@/features/conflicts/types'
import type { DetailField } from '@/features/matters/fields'
import type { MatterStatus, MatterType, Party } from '@/features/matters/types'
import type { Emirate } from '@/lib/countries'
import type { Permission, Role } from '@/lib/permissions'
import type { LocalizedText } from '@/lib/types'
import type { OfficeTables } from './types-office'
import type { WorkTables } from './types-work'
import type { LitigationDatabase } from './litigation-types'

/** Integer fils (1 AED = 100 fils), so the mock server never does float arithmetic. */
export type Fils = number

export interface DbUser {
  id: string
  role: Role
  name: LocalizedText
  title: LocalizedText
  email: string
  /** The six accounts offered by the demo role switcher. */
  demo: boolean
  /** The one client a client user belongs to. */
  client_id?: string
  /** A deactivated account cannot sign in and holds no permissions. */
  disabled?: boolean
  /** Set until an invited person signs in for the first time. */
  invited_on?: string | null
}

/** What users type is stored as they wrote it, in both languages. Seed data has real translations. */
interface Decision<T extends string> {
  id: string
  decision: T
  reason: LocalizedText
  by: string
  created_at: string
}

export interface DbAddress {
  /** Building, office and street. */
  address: LocalizedText
  city: LocalizedText
  /** Null outside the UAE. */
  emirate: Emirate | null
  /** State or province outside the UAE. */
  region: LocalizedText
  /** ISO 3166 country code. */
  country: string
}

export interface DbClient extends DbAddress {
  id: string
  type: ClientType
  name: LocalizedText
  consultant_id: string
  phone: string
  email: string
  /** Ten digits. Null while the client has not joined the e-invoicing network. */
  participant_id: string | null
  preferred_language: 'en' | 'ar'
  source: ClientSource
  created_on: string
  archived: { reason: LocalizedText; on: string } | null
  individual: IndividualDetails | null
  company: CompanyDetails | null
  contacts: Contact[]
  kyc: {
    status: Exclude<KycStatus, 'expired'>
    risk: RiskLevel | null
    pep: boolean
    screening: ScreeningStatus
    screened_on: string | null
    documents: { key: KycDocumentKey; received_on: string | null; expires_on: string | null }[]
    decisions: Decision<'approved' | 'rejected'>[]
  }
}

export type DbFee =
  | { type: 'hourly'; hourly_rate: Fils; cap: Fils | null }
  | { type: 'fixed'; amount: Fils }
  | { type: 'milestone'; milestones: { title: LocalizedText; amount: Fils }[] }
  | { type: 'retainer'; monthly_amount: Fils; hours_included: number }

export interface DbMatter {
  id: string
  client_id: string
  /** The lead consultant. */
  lawyer_id: string
  team_ids: string[]
  created_by: string
  /** Both languages are empty until the draft gets a title. */
  title: LocalizedText
  description: LocalizedText
  type: MatterType | null
  details: Partial<Record<DetailField, string>>
  status: MatterStatus
  confidential: boolean
  opened_on: string
  fee: DbFee | null
  closed: { note: LocalizedText; by: string; at: string } | null
}

export interface DbParty extends Party {
  matter_id: string
}

export interface DbMatch {
  id: string
  term: number
  score: number
  role: MatchRole
  relation: string | null
  matched_on: 'name' | 'identifier'
  name: LocalizedText
  client_id: string | null
  matter_ids: string[]
}

export interface DbConflictCheck {
  id: string
  matter_id: string | null
  terms: CheckTerm[]
  matches: DbMatch[]
  status: CheckStatus
  decisions: Decision<ConflictDecision>[]
  created_by: string
  created_at: string
}

export interface DbActivity {
  id: string
  client_id: string
  /** Set when the entry is about a matter, so confidential matters stay out of the client's history. */
  matter_id: string | null
  /** Set when the entry is about a case of that matter. */
  case_id?: string
  description: LocalizedText
  by: string
  created_at: string
}

export type { DbInvoice, DbTimeEntry } from './types-work'

export interface DbNotification {
  id: string
  permission: Permission
  /** Hides the notification from users who may not see this matter. */
  matter_id?: string
  /** Limits the notification to these people. */
  user_ids?: string[]
  title: LocalizedText
  body: LocalizedText
  url: string
  created_at: string
  read_by: string[]
}

export interface Database extends WorkTables, LitigationDatabase, OfficeTables {
  users: DbUser[]
  clients: DbClient[]
  matters: DbMatter[]
  parties: DbParty[]
  conflictChecks: DbConflictCheck[]
  activities: DbActivity[]
  notifications: DbNotification[]
}
