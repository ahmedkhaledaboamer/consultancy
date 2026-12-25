import type { IsoDate, IsoDateTime, LocalizedText, MatterRef, Money, Person } from '@/lib/types'

export const TIME_STATUSES = ['draft', 'submitted', 'approved', 'rejected', 'billed'] as const
export type TimeStatus = (typeof TIME_STATUSES)[number]

export interface TaskRef {
  id: string
  title: LocalizedText
}

export interface Timer {
  id: string
  matter: MatterRef
  task: TaskRef | null
  description: LocalizedText
  billable: boolean
  started_at: IsoDateTime
  /** At the moment the API answered, so a wrong clock on the device does not matter. */
  elapsed_seconds: number
}

export interface TimerInput {
  matter_id: string
  task_id: string
  description: string
  billable: boolean
  /** Stops and saves the timer that is already running. */
  replace?: boolean
}

export interface TimeEntry {
  id: string
  matter: MatterRef
  task: TaskRef | null
  user: Person
  date: IsoDate
  /** "1:30" */
  duration: string
  /** "1.50" */
  hours: string
  /** Null when the matter is confidential and the user may not see it. */
  description: LocalizedText | null
  billable: boolean
  rate: Money
  /** "0.00" when it is not billable. */
  amount: Money
  status: TimeStatus
  rejection: { reason: LocalizedText; by: Person; at: IsoDateTime } | null
  invoice_id: string | null
  can: { edit: boolean; submit: boolean; approve: boolean }
}

export interface TimeTotals {
  hours: string
  billable_hours: string
  amount: Money
  unbilled_hours: string
  unbilled_amount: Money
}

export interface TimeFilters {
  search?: string
  matter?: string
  user?: string
  status?: string
  billable?: string
  from?: string
  to?: string
  sort?: string
  page?: number
  per_page?: number
}

export interface TimeInput {
  matter_id: string
  task_id: string
  date: string
  duration: string
  description: string
  billable: boolean
}

export interface WeekCell {
  date: IsoDate
  duration: string | null
  entries: TimeEntry[]
}

export interface WeekView {
  start: IsoDate
  previous: IsoDate
  next: IsoDate
  days: { date: IsoDate; is_today: boolean; total: string }[]
  rows: { key: string; matter: MatterRef; task: TaskRef | null; cells: WeekCell[]; total: string }[]
  total: string
  billable: string
  draft_ids: string[]
}

export interface Rate {
  rate: Money
  source: 'agreement' | 'standard'
}
