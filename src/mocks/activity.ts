import type { ActivityItem, LocalizedText } from '@/lib/types'
import { db } from './db'
import { nowIso } from './db/clock'
import type { DbActivity, DbUser } from './db/types'

export function record(user: DbUser, target: { client_id: string; matter_id?: string; case_id?: string }, en: string, ar: string): void {
  const description: LocalizedText = { en, ar }
  db.activities.push({
    id: `ACT-${String(db.activities.length + 1).padStart(4, '0')}`,
    client_id: target.client_id,
    matter_id: target.matter_id ?? null,
    ...(target.case_id && { case_id: target.case_id }),
    description,
    by: user.id,
    created_at: nowIso(),
  })
}

/** Newest first. Entries of the same second keep the order they happened in. */
export const toActivity = (rows: DbActivity[]): ActivityItem[] =>
  rows
    .toSorted((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id))
    .map(({ id, description, by, created_at }) => ({
      id, description, created_at, actor: db.users.find((u) => u.id === by)!.name,
    }))
