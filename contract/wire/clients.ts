export interface KycDecisionRequest {
  decision: 'approved' | 'rejected'
  reason: string
}
