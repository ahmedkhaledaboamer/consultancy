import type { JudgmentInput } from '@/features/cases/types'

export interface AssignAdvocateRequest {
  advocate_id: string
}

/** The form with the file replaced by the id of its upload. */
export type JudgmentRequest = Omit<JudgmentInput, 'document'> & { document: string | null }

export interface ReviewSuggestionsRequest {
  /** The rules whose deadlines to add. Empty when none applies. */
  rule_ids: string[]
}

export interface AttachFileRequest {
  /** The id of a finished upload. */
  file: string | null
}
