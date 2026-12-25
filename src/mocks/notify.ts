import type { LocalizedText } from '@/lib/types'
import { db } from './db'
import { nowIso } from './db/clock'
import type { DbNotification } from './db/types'
import { nextId } from './ids'

/** Tells one person, or everybody with a permission, that something needs them. */
export function notify(
  target: Pick<DbNotification, 'permission' | 'matter_id' | 'url'> & { user_id?: string; except?: string },
  title: LocalizedText,
  body: LocalizedText,
): void {
  const { except, user_id, ...row } = target
  db.notifications.push({
    ...row, ...(user_id && { user_ids: [user_id] }), id: nextId('ntf_', db.notifications, 3), title, body, created_at: nowIso(), read_by: except ? [except] : [],
  })
}
