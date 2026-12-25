import type { KycStatus } from '@/features/clients/types'
import type { CheckStatus } from '@/features/conflicts/types'
import type { IsoDate, IsoDateTime, LocalizedText, Money, Person } from '@/lib/types'
import type { DetailField } from './fields'

export const MATTER_STATUSES = ['draft', 'conflict_review', 'active', 'on_hold', 'closed'] as const
export type MatterStatus = (typeof MATTER_STATUSES)[number]

export const MATTER_TYPES = ['litigation', 'contract', 'advisory', 'company_formation', 'arbitration'] as const
export type MatterType = (typeof MATTER_TYPES)[number]

export const FEE_TYPES = ['hourly', 'fixed', 'milestone', 'retainer'] as const
export type FeeType = (typeof FEE_TYPES)[number]

export const PARTY_ROLES = ['opponent', 'related_party'] as const
export type PartyRole = (typeof PARTY_ROLES)[number]

export const PARTY_RELATIONS = [
  'counterparty', 'guarantor', 'shareholder', 'family_member', 'insurer', 'witness', 'other',
] as const
export type PartyRelation = (typeof PARTY_RELATIONS)[number]

export const CLOSING_ITEMS = ['work', 'documents', 'invoices', 'funds', 'client'] as const
export type ClosingItem = (typeof CLOSING_ITEMS)[number]

export interface MatterListItem {
  id: string
  title: LocalizedText
  /** Null while a draft has not reached that step. */
  type: MatterType | null
  status: MatterStatus
  client: { id: string; name: LocalizedText }
  lead: Person
  confidential: boolean
  opened_on: IsoDate
  /** Statuses this user may move the matter to. The API still checks every move. */
  allowed_statuses: MatterStatus[]
}

export interface Party {
  id: string
  role: PartyRole
  relation: PartyRelation | null
  type: 'individual' | 'company'
  name: LocalizedText
  identifier: string
  phone: string
  email: string
}

export interface Milestone {
  title: LocalizedText
  amount: Money
}

export type FeeAgreement =
  | { type: 'hourly'; hourly_rate: Money; cap: Money | null }
  | { type: 'fixed'; amount: Money }
  | { type: 'milestone'; milestones: Milestone[]; total: Money }
  | { type: 'retainer'; monthly_amount: Money; hours_included: number }

/** The latest check of a matter. "outdated" means the parties changed after it. */
export type MatterConflictState = CheckStatus | 'not_run' | 'outdated'

export type RequirementKey = 'setup' | 'conflict_check' | 'client_kyc'

export interface Matter extends MatterListItem {
  /** As typed, so empty for an untitled draft. */
  title_input: LocalizedText
  description: LocalizedText
  details: Partial<Record<DetailField, string>>
  team: Person[]
  created_by: Person
  fee: FeeAgreement | null
  parties: Party[]
  conflict: { state: MatterConflictState; check_id: string | null }
  client_kyc: KycStatus
  /** What the API asks for before the matter may become active. */
  activation: { key: RequirementKey; met: boolean; message: LocalizedText }[]
  /** Open work the user should know about before closing. Null when the role may not see it. */
  outstanding: { deadlines: number | null; hearings: number | null; invoices: number | null }
  closed: { note: LocalizedText; by: Person; at: IsoDateTime } | null
}

export interface BoardColumn {
  status: MatterStatus
  total: number
  matters: MatterListItem[]
}

export interface MatterListFilters {
  search?: string
  type?: string
  status?: string
  lead?: string
  client?: string
  sort?: string
  page?: number
  per_page?: number
}

/** Every step of the wizard sends only its own part. */
export interface MatterInput {
  client_id?: string
  type?: MatterType | ''
  title_en?: string
  title_ar?: string
  description?: string
  details?: Partial<Record<DetailField, string>>
  lead_id?: string
  team_ids?: string[]
  confidential?: boolean
  fee?: FeeInput
  /** Saves a step that is not finished yet. */
  draft?: boolean
}

export interface FeeInput {
  type: FeeType
  hourly_rate?: string
  cap?: string
  amount?: string
  monthly_amount?: string
  hours_included?: string
  milestones?: { title: string; amount: string }[]
}

export interface PartyInput {
  role: PartyRole
  relation: PartyRelation | null
  type: 'individual' | 'company'
  name_en: string
  name_ar: string
  identifier: string
  phone: string
  email: string
}

export interface StatusInput {
  status: MatterStatus
  checklist?: ClosingItem[]
  note?: string
}
