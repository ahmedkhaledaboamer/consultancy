import type { CompletionInput } from '@/features/deadlines/types'

export interface DeadlinePreviewRequest {
  case_id: string
  trigger_on: string
}

export interface RecalculateRequest {
  start_on: string
}

export interface RecalculatedDates {
  start_on: string
  due_on: string
}

export interface ResponsibleRequest {
  responsible_id: string
}

/** The form with the file replaced by the id of its upload. */
export type CompletionRequest = Omit<CompletionInput, 'proof'> & { proof: string | null }
