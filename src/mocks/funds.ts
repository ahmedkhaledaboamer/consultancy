import type { FundBalance, FundMovement } from '@/features/funds/types'
import type { LocalizedText } from '@/lib/types'
import { canSeeMatter, matterRef, person } from './access'
import { db } from './db'
import { sum, toMoney } from './db/money'
import type { DbUser } from './db/types'
import type { DbFundMovement } from './db/types-work'
import { can } from './http'

// Money the firm holds for its clients. It is never income: nothing here feeds the revenue figures.

const signed = (m: DbFundMovement) => (m.direction === 'in' ? m.amount : -m.amount)
const isPosted = (m: DbFundMovement) => m.status === 'posted'

/** The sum of posted movements. Nothing else stores a balance, so the two can never disagree. */
export const fundBalance = (rows: DbFundMovement[]) => sum(rows.filter(isPosted).map(signed))
export const pendingOut = (rows: DbFundMovement[]) =>
  sum(rows.filter((m) => m.status === 'pending' && m.direction === 'out').map((m) => m.amount))

export const movementsOf = (clientId: string, matterId?: string) =>
  db.fundMovements.filter((m) => m.client_id === clientId && (!matterId || m.matter_id === matterId))

/** Order of posting. */
export const inOrder = (rows: DbFundMovement[]) =>
  rows.toSorted((a, b) => (a.decided_at ?? a.requested_at).localeCompare(b.decided_at ?? b.requested_at) || a.id.localeCompare(b.id))

export const OWN_REQUEST: LocalizedText = {
  en: 'You requested this movement, so another authorised person must approve it.',
  ar: 'أنت من طلب هذه الحركة، لذا يجب أن يعتمدها شخص مخوّل آخر.',
}

export function toMovement(user: DbUser, m: DbFundMovement): FundMovement {
  const client = db.clients.find((c) => c.id === m.client_id)!
  const visible = canSeeMatter(user, db.matters.find((row) => row.id === m.matter_id)!)
  const pending = m.status === 'pending'
  const approver = can(user, 'client_funds.approve')
  const own = m.requested_by === user.id
  const reversal = db.fundMovements.find((row) => row.reverses === m.id && row.status !== 'rejected')
  let balance_after: string | null = null
  if (isPosted(m)) {
    const rows = inOrder(movementsOf(m.client_id, m.matter_id).filter(isPosted))
    balance_after = toMoney(fundBalance(rows.slice(0, rows.indexOf(m) + 1)))
  }
  return {
    id: m.id,
    client: { id: client.id, name: client.name },
    matter: matterRef(user, m.matter_id),
    type: m.type,
    direction: m.direction,
    amount: toMoney(m.amount),
    balance_after,
    date: m.date,
    reason: visible ? m.reason : null,
    reference: m.reference,
    invoice_id: m.invoice_id,
    status: m.status,
    requested_by: person(m.requested_by),
    requested_at: m.requested_at,
    decided_by: m.decided_by ? person(m.decided_by) : null,
    decided_at: m.decided_at,
    rejection: visible ? m.rejection : null,
    reverses: m.reverses,
    reversed_by: reversal?.id ?? null,
    can: {
      approve: pending && approver && !own,
      reject: pending && approver && !own,
      reverse: isPosted(m) && m.type !== 'reversal' && !reversal && can(user, 'client_funds.manage'),
      blocked: pending && approver && own ? OWN_REQUEST : null,
    },
  }
}

const figures = (rows: DbFundMovement[]) => {
  const balance = fundBalance(rows)
  const pending = pendingOut(rows)
  return { balance: toMoney(balance), pending_out: toMoney(pending), available: toMoney(balance - pending) }
}

export function toFundBalance(user: DbUser, clientId: string): FundBalance {
  const client = db.clients.find((c) => c.id === clientId)!
  const rows = movementsOf(clientId)
  const matterIds = [...new Set(rows.map((m) => m.matter_id))].toSorted()
  return {
    id: client.id,
    client: { id: client.id, name: client.name },
    ...figures(rows),
    // The key must not be the reference of a matter that the user may not see.
    matters: matterIds.map((id, i) => ({ key: `${clientId}-${i}`, matter: matterRef(user, id), ...figures(movementsOf(clientId, id)) })),
  }
}
