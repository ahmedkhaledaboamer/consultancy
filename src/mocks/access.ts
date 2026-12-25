import type { LocalizedText, MatterRef, Person } from '@/lib/types'
import { db } from './db'
import type { DbMatter, DbUser } from './db/types'
import { rolePermissions } from './permissions'

/** Confidential matters are open to partners, to the people who work on them, and to nobody else. */
export const canSeeMatter = (user: DbUser, matter: DbMatter) =>
  rolePermissions[user.role].includes('matters.view_confidential') || !matter.confidential || worksOn(user, matter)

export const worksOn = (user: DbUser, matter: DbMatter) =>
  matter.lawyer_id === user.id || matter.created_by === user.id || matter.team_ids.includes(user.id)

const UNTITLED: LocalizedText = { en: 'Untitled matter', ar: 'ملف بلا عنوان' }
export const matterTitle = ({ title }: DbMatter): LocalizedText =>
  title.en || title.ar ? { en: title.en || title.ar, ar: title.ar || title.en } : UNTITLED

/** The only way a handler should mention a matter, so nothing confidential slips out. */
export function matterRef(user: DbUser, matterId: string): MatterRef {
  const matter = db.matters.find((m) => m.id === matterId)!
  return canSeeMatter(user, matter)
    ? { restricted: false, id: matter.id, title: matterTitle(matter) }
    : { restricted: true, id: null, title: null }
}

export function person(userId: string): Person {
  const { id, name } = db.users.find((u) => u.id === userId)!
  return { id, name }
}

/** Text typed by a user is shown as written in both languages. */
export const typed = (text: unknown): LocalizedText => {
  const value = typeof text === 'string' ? text.trim() : ''
  return { en: value, ar: value }
}
