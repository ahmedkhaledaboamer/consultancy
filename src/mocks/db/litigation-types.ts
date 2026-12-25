import type { FeeBasis, PaymentMethod, SpokenLanguage } from '@/features/advocates/types'
import type { CaseLevel, CaseStatus, ClientRole, JudgmentOutcome } from '@/features/cases/types'
import type { AppliedRule, DeadlineEvent } from '@/features/deadlines/types'
import type { HearingResult } from '@/features/hearings/types'
import type { LocalizedText } from '@/lib/types'

type Fils = number

export interface DbAdvocate {
  id: string
  name: LocalizedText
  firm: LocalizedText
  licence_number: string
  authority_id: string
  licence_expires_on: string
  court_ids: string[]
  languages: SpokenLanguage[]
  phone: string
  email: string
  address: LocalizedText
}

export interface DbAgreement {
  id: string
  advocate_id: string
  case_id: string
  basis: FeeBasis
  rate: Fils
  stages: { level: CaseLevel; amount: Fils }[]
  signed_on: string
  document_id: string | null
  payments: {
    id: string
    amount: Fils
    paid_on: string
    method: PaymentMethod
    reference: string
    recorded_by: string
  }[]
}

export interface DbJudgment {
  id: string
  issued_on: string
  summary: LocalizedText
  outcome: JudgmentOutcome
  amount_awarded: Fils | null
  document_id: string | null
  recorded_by: string
  /** Somebody has decided which suggested deadlines apply. */
  reviewed: boolean
}

export interface DbCaseLevel {
  level: CaseLevel
  number: string
  year: string
  court_id: string
  circuit_id: string | null
  status: CaseStatus
  filed_on: string | null
  judgment: DbJudgment | null
}

/** One dispute, from the first court to execution. Every level has its own number, court and status. */
export interface DbCase {
  id: string
  matter_id: string
  type_id: string
  client_role: ClientRole
  claim_amount: Fils | null
  opponent_ids: string[]
  opposing_counsel: string
  consultant_id: string
  advocate_id: string | null
  /** Oldest first. The last one is where the case stands. */
  levels: DbCaseLevel[]
}

export interface DbHearing {
  id: string
  case_id: string
  level: CaseLevel
  starts_at: string
  duration_minutes: number
  type_id: string
  court_id: string
  room: string
  video_link: string
  advocate_id: string | null
  attendee_ids: string[]
  notes: LocalizedText
  required_documents: { name: string; ready: boolean }[]
  outcome: { result: HearingResult; decision: LocalizedText; recorded_by: string; recorded_at: string } | null
  actions: { id: string; title: LocalizedText; assignee_id: string; due_on: string; task_id: string | null }[]
  /** The hearing this one continues. */
  previous_id: string | null
}

export interface DbDeadlineRule {
  id: string
  title: LocalizedText
  event_id: string
  court_type_id: string
  days: number
  legal_reference: LocalizedText
  effective_from: string
  effective_to: string | null
}

export interface DbDeadline {
  id: string
  matter_id: string
  case_id: string
  title: LocalizedText
  trigger: { name: LocalizedText; date: string }
  start_on: string
  due_on: string
  rule: AppliedRule | null
  responsible_id: string
  verified: { by: string; at: string } | null
  completed: { by: string; at: string; note: LocalizedText | null; document_id: string | null } | null
  history: (Omit<DeadlineEvent, 'by'> & { by: string })[]
}

/** A paper of an advocate, such as a licence. Files about a case are in the documents module. */
export interface DbAdvocateFile {
  id: string
  advocate_id: string
  file_name: string
  mime: string
  size: number
  key: string
  uploaded_by: string
  uploaded_at: string
}

export interface LitigationDatabase {
  advocates: DbAdvocate[]
  advocateFiles: DbAdvocateFile[]
  agreements: DbAgreement[]
  cases: DbCase[]
  hearings: DbHearing[]
  deadlines: DbDeadline[]
  deadlineRules: DbDeadlineRule[]
  /** Who has read each deadline alert. Alerts themselves are worked out from the deadlines. */
  alertReads: Record<string, string[]>
}
