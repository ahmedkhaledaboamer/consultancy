import type { IsoDateTime, LocalizedText, MatterRef, Person } from '@/lib/types'

export const CHECK_STATUSES = ['open', 'clear', 'conflict', 'partner_review'] as const
export type CheckStatus = (typeof CHECK_STATUSES)[number]

export const DECISIONS = ['clear', 'conflict', 'partner_review'] as const
export type Decision = (typeof DECISIONS)[number]

export type MatchLevel = 'exact' | 'strong' | 'possible'
export type MatchRole = 'client' | 'opponent' | 'related_party'

export interface CheckTerm {
  name: LocalizedText
  identifier: string
}

export interface ConflictCheckListItem {
  id: string
  status: CheckStatus
  terms: CheckTerm[]
  matter: MatterRef | null
  matches_count: number
  created_by: Person
  created_at: IsoDateTime
}

export interface ConflictMatch {
  id: string
  /** Position in `terms` of the name that matched. */
  term: number
  level: MatchLevel
  score: number
  role: MatchRole
  relation: string | null
  matched_on: 'name' | 'identifier'
  /** Null when the match comes from a confidential matter the user may not see. */
  name: LocalizedText | null
  client_id: string | null
  matters: MatterRef[]
}

export interface CheckDecision {
  id: string
  decision: Decision
  reason: LocalizedText
  by: Person
  created_at: IsoDateTime
}

export interface ConflictCheck extends ConflictCheckListItem {
  matches: ConflictMatch[]
  decisions: CheckDecision[]
  /** Decisions this user may record now. Empty when the check is settled or needs someone else. */
  allowed_decisions: Decision[]
}

export type RunCheckInput = { name: string; identifier: string } | { matter_id: string }
