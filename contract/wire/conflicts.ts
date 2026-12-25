import type { Decision } from '@/features/conflicts/types'

export interface ConflictDecisionRequest {
  decision: Decision
  reason: string
}
