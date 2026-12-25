import type { AttachedFile } from '@/features/advocates/types'
import type { CaseRef, NamedOption } from '@/features/cases/types'
import type { IsoDate, IsoDateTime, LocalizedText, MatterRef, Person } from '@/lib/types'

export const URGENCIES = ['overdue', 'day_1', 'day_3', 'day_7', 'day_14', 'later'] as const
export type Urgency = (typeof URGENCIES)[number]

export const VERIFICATIONS = ['unverified', 'verified'] as const
export type Verification = (typeof VERIFICATIONS)[number]

export const DEADLINE_STATUSES = ['open', 'completed'] as const
export type DeadlineStatus = (typeof DEADLINE_STATUSES)[number]

/** The rule as it stood when the date was worked out, so later edits to the table change nothing here. */
export interface AppliedRule {
  id: string
  title: LocalizedText
  days: number
  court_type: LocalizedText
  legal_reference: LocalizedText
}

export interface DeadlineListItem {
  id: string
  title: LocalizedText
  case: CaseRef
  matter: MatterRef
  /** What started the period, such as a judgment. */
  trigger: { name: LocalizedText; date: IsoDate }
  start_on: IsoDate
  due_on: IsoDate
  /** Both are counted by the API. Null once the deadline is completed. */
  days_remaining: number | null
  urgency: Urgency | null
  rule: AppliedRule | null
  responsible: Person
  status: DeadlineStatus
  verification: Verification
  verified: { by: Person; at: IsoDateTime } | null
}

export interface DeadlineEvent {
  id: string
  type: 'created' | 'verified' | 'dates_changed' | 'reassigned' | 'completed'
  by: Person
  at: IsoDateTime
  reason: LocalizedText | null
  /** Set when the dates changed. */
  dates: { from: { start_on: IsoDate; due_on: IsoDate }; to: { start_on: IsoDate; due_on: IsoDate } } | null
}

export interface Deadline extends DeadlineListItem {
  completed: { by: Person; at: IsoDateTime; note: LocalizedText | null; proof: AttachedFile | null } | null
  history: DeadlineEvent[]
  can_verify: boolean
  can_change: boolean
  can_reassign: boolean
}

export interface DeadlineListFilters {
  search?: string
  status?: string
  urgency?: string
  verification?: string
  responsible?: string
  case?: string
  matter?: string
  sort?: string
  page?: number
  per_page?: number
}

/** A deadline the API worked out but has not saved. */
export interface DeadlineSuggestion {
  rule: AppliedRule
  trigger: { name: LocalizedText; date: IsoDate }
  start_on: IsoDate
  due_on: IsoDate
}

export interface DeadlineInput {
  case_id: string
  title: string
  /** Empty when the court set the date itself. */
  rule_id: string
  trigger: string
  trigger_on: string
  start_on: string
  due_on: string
  responsible_id: string
}

export interface DatesInput {
  start_on: string
  due_on: string
  reason: string
}

export interface CompletionInput {
  note: string
  proof: File | null
}

export interface DeadlineRule {
  id: string
  title: LocalizedText
  event: NamedOption
  court_type: NamedOption
  days: number
  legal_reference: LocalizedText
  effective_from: IsoDate
  effective_to: IsoDate | null
  /** Whether the rule is in force today. */
  state: 'current' | 'future' | 'ended'
}

export interface RuleInput {
  title_en: string
  title_ar: string
  event_id: string
  court_type_id: string
  days: string
  legal_reference: string
  effective_from: string
  effective_to: string
}
