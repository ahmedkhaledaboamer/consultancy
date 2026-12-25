import type { AdvocateRef, AttachedFile } from '@/features/advocates/types'
import type { DeadlineSuggestion } from '@/features/deadlines/types'
import type { IsoDate, IsoDateTime, LocalizedText, MatterRef, Money, Person } from '@/lib/types'

/** "arbitration" is for tribunals, which are not part of the court levels. */
export const CASE_LEVELS = ['first_instance', 'appeal', 'cassation', 'execution', 'arbitration'] as const
export type CaseLevel = (typeof CASE_LEVELS)[number]

export const CASE_STATUSES = ['preparing', 'filed', 'ongoing', 'reserved', 'judged', 'closed'] as const
export type CaseStatus = (typeof CASE_STATUSES)[number]

export const CLIENT_ROLES = ['claimant', 'defendant'] as const
export type ClientRole = (typeof CLIENT_ROLES)[number]

export const JUDGMENT_OUTCOMES = ['won', 'lost', 'partial', 'settled'] as const
export type JudgmentOutcome = (typeof JUDGMENT_OUTCOMES)[number]

export interface NamedOption {
  id: string
  name: LocalizedText
}

export interface Court extends NamedOption {
  /** The kind of court that deadline rules refer to. */
  type_id: string
  levels: CaseLevel[]
  circuits: NamedOption[]
}

/** Every list that a court form chooses from. Kept by the API, never in the UI. */
export interface CourtOptions {
  courts: Court[]
  case_types: NamedOption[]
  hearing_types: NamedOption[]
  trigger_events: NamedOption[]
  court_types: NamedOption[]
  licence_authorities: NamedOption[]
}

/** A case as hearings, deadlines and fees refer to it. */
export interface CaseRef {
  id: string
  /** Null until the court has given the current level a number. */
  case_number: string | null
  court: LocalizedText
}

export interface CaseListItem {
  id: string
  case_number: string | null
  matter: MatterRef
  client: { id: string; name: LocalizedText }
  court: NamedOption
  level: CaseLevel
  status: CaseStatus
  client_role: ClientRole
  type: NamedOption
  advocate: AdvocateRef | null
  consultant: Person
  next_hearing_at: IsoDateTime | null
  confidential: boolean
}

export interface Judgment {
  id: string
  case_id: string
  level: CaseLevel
  case_number: string | null
  issued_on: IsoDate
  summary: LocalizedText
  outcome: JudgmentOutcome
  amount_awarded: Money | null
  document: AttachedFile | null
  recorded_by: Person
  /** Deadlines the API suggests and nobody has looked at yet. */
  suggestions: DeadlineSuggestion[]
}

export interface CaseLevelRow {
  level: CaseLevel
  case_number: string | null
  court: NamedOption
  circuit: NamedOption | null
  status: CaseStatus
  filed_on: IsoDate | null
  judgment: { issued_on: IsoDate; outcome: JudgmentOutcome } | null
  current: boolean
}

export interface CourtCase extends CaseListItem {
  number: string
  year: string
  circuit: NamedOption | null
  claim_amount: Money | null
  opponents: { id: string; name: LocalizedText }[]
  opposing_counsel: string
  filed_on: IsoDate | null
  levels: CaseLevelRow[]
  /** What this user may do next. The API still checks every step. */
  allowed_statuses: CaseStatus[]
  next_levels: CaseLevel[]
  can_record_judgment: boolean
  can_edit: boolean
  can_change_advocate: boolean
  can_reassign: boolean
}

export interface CaseListFilters {
  search?: string
  court?: string
  level?: string
  status?: string
  advocate?: string
  consultant?: string
  matter?: string
  sort?: string
  page?: number
  per_page?: number
}

/** A matter that a new case may be added to, with what the form needs to know about it. */
export interface CaseMatterOption {
  id: string
  title: LocalizedText
  client: LocalizedText
  lead_id: string
  opponents: { id: string; name: LocalizedText }[]
}

export interface CaseInput {
  matter_id?: string
  level?: string
  court_id: string
  circuit_id: string
  type_id: string
  client_role: string
  number: string
  year: string
  claim_amount: string
  opponent_ids: string[]
  opposing_counsel: string
  consultant_id: string
  advocate_id?: string
}

export interface CaseStatusInput {
  status: CaseStatus
  number?: string
  year?: string
  filed_on?: string
  note?: string
}

export interface LevelInput {
  level: string
  court_id: string
  circuit_id: string
}

export interface JudgmentInput {
  issued_on: string
  summary: string
  outcome: string
  amount_awarded: string
  document: File | null
}
