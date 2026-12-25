import type { AdvocateRef } from '@/features/advocates/types'
import type { CaseLevel, CaseRef, CaseStatus, NamedOption } from '@/features/cases/types'
import type { IsoDate, IsoDateTime, LocalizedText, MatterRef, Person } from '@/lib/types'

/** "needs_update" is a hearing that has passed without an outcome. The API decides when. */
export const HEARING_STATES = ['scheduled', 'needs_update', 'held', 'adjourned'] as const
export type HearingState = (typeof HEARING_STATES)[number]

export const HEARING_RESULTS = ['heard', 'adjourned', 'reserved', 'judgment'] as const
export type HearingResult = (typeof HEARING_RESULTS)[number]

export const DURATIONS = [30, 60, 90, 120, 180] as const

export interface HearingListItem {
  id: string
  starts_at: IsoDateTime
  ends_at: IsoDateTime
  state: HearingState
  type: NamedOption
  court: NamedOption
  room: string
  video_link: string
  case: CaseRef
  matter: MatterRef
  client: LocalizedText
  advocate: AdvocateRef | null
  consultant: Person
}

/** A task made from an action. The task itself belongs to the tasks module. */
export interface ActionTask {
  id: string
  /** Null when the user may not open the task. */
  details: { title: LocalizedText; assignee: Person; due_on: IsoDate | null } | null
}

export interface HearingAction {
  id: string
  title: LocalizedText
  assignee: Person
  due_on: IsoDate
  task: ActionTask | null
}

export interface HearingLink {
  id: string
  starts_at: IsoDateTime
  state: HearingState
}

export interface Hearing extends HearingListItem {
  level: CaseLevel
  case_status: CaseStatus
  duration_minutes: number
  attendees: Person[]
  notes: LocalizedText
  required_documents: { name: string; ready: boolean }[]
  outcome: {
    result: HearingResult
    decision: LocalizedText
    recorded_by: Person
    recorded_at: IsoDateTime
  } | null
  actions: HearingAction[]
  previous: HearingLink | null
  next: HearingLink | null
  can_edit: boolean
  can_record_outcome: boolean
}

export interface HearingFilters {
  from?: IsoDate
  to?: IsoDate
  consultant?: string
  advocate?: string
  court?: string
  case?: string
  matter?: string
  state?: string
}

/** Date and time as written on the court notice: Dubai time, whatever the device says. */
export interface HearingInput {
  case_id: string
  date: string
  time: string
  duration_minutes: string
  type_id: string
  court_id: string
  room: string
  video_link: string
  advocate_id: string
  attendee_ids: string[]
  notes: string
  required_documents: { name: string; ready: boolean }[]
  confirm_clash?: boolean
}

export interface OutcomeInput {
  result: string
  decision: string
  actions: { title: string; assignee_id: string; due_on: string }[]
  next_date: string
  next_time: string
  next_type_id: string
  confirm_clash?: boolean
}

export interface ClashQuery {
  case_id: string
  hearing_id?: string
  date: string
  time: string
  duration_minutes: string
  advocate_id: string
  attendee_ids: string[]
}

export interface Clash {
  person: LocalizedText
  role: 'advocate' | 'consultant'
  /** Null when the user may not see the other hearing. Then all they learn is that the person is busy. */
  hearing: { id: string; case_number: string | null; starts_at: IsoDateTime; ends_at: IsoDateTime } | null
}

/** The views drawn by the calendar. The agenda is a list of its own. */
export type CalendarView = 'month' | 'week' | 'day'
