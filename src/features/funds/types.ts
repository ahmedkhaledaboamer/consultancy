import type { FirmProfile, Party } from '@/features/billing/types'
import type { IsoDate, IsoDateTime, LocalizedText, MatterRef, Money, Person } from '@/lib/types'

export const MOVEMENT_TYPES = ['deposit', 'disbursement', 'refund', 'transfer', 'reversal'] as const
export type MovementType = (typeof MOVEMENT_TYPES)[number]
/** A reversal starts from the movement it undoes, not from the form. */
export const REQUEST_TYPES = ['deposit', 'disbursement', 'refund', 'transfer'] as const
export type RequestType = (typeof REQUEST_TYPES)[number]

export const MOVEMENT_STATUSES = ['pending', 'posted', 'rejected'] as const
export type MovementStatus = (typeof MOVEMENT_STATUSES)[number]

export interface FundMovement {
  id: string
  client: { id: string; name: LocalizedText }
  matter: MatterRef
  type: MovementType
  direction: 'in' | 'out'
  amount: Money
  /** Balance of the matter after the movement. Null until it is posted. */
  balance_after: Money | null
  date: IsoDate
  /** Null when the matter is confidential and the user may not see it. */
  reason: LocalizedText | null
  reference: string
  invoice_id: string | null
  status: MovementStatus
  requested_by: Person
  requested_at: IsoDateTime
  decided_by: Person | null
  decided_at: IsoDateTime | null
  rejection: LocalizedText | null
  /** The movement this one undoes, and the one that undid this. */
  reverses: string | null
  reversed_by: string | null
  can: {
    approve: boolean
    reject: boolean
    reverse: boolean
    /** Why the user cannot approve it, such as having requested it. */
    blocked: LocalizedText | null
  }
}

export interface FundBalance {
  id: string
  client: { id: string; name: LocalizedText }
  balance: Money
  /** Promised to movements that still wait for approval. */
  pending_out: Money
  available: Money
  matters: { key: string; matter: MatterRef; balance: Money; pending_out: Money; available: Money }[]
}

export interface FundsSummary {
  total: Money
  clients: number
  pending: { count: number; amount: Money }
}

export interface MovementFilters {
  search?: string
  client?: string
  matter?: string
  type?: string
  status?: string
  sort?: string
  page?: number
  per_page?: number
}

export interface MovementInput {
  type: RequestType
  client_id: string
  matter_id: string
  amount: string
  date: string
  reason: string
  reference: string
  invoice_id: string
}

export interface FundsStatement {
  client: Party
  matter: MatterRef | null
  from: IsoDate
  to: IsoDate
  opening: Money
  money_in: Money
  money_out: Money
  closing: Money
  movements: FundMovement[]
  firm: FirmProfile
  prepared_at: IsoDateTime
}
