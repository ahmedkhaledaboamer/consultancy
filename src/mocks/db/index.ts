import { today } from './clock'
import { createSeed } from './seed'
import type { Database } from './types'

// Kept in sessionStorage so changes survive a reload but reset with the tab.
// Raise the version when the shape changes. The key includes the date because the demo data is relative to today.
const DB_KEY = `mock.db.v7.${today()}`
const SESSION_KEY = 'mock.session'

function load(): Database {
  try {
    const saved = sessionStorage.getItem(DB_KEY)
    if (saved) return JSON.parse(saved) as Database
  } catch {
    // Fall through to fresh data.
  }
  return createSeed()
}

export let db: Database = load()

/** Call after every mutation. */
export function persist(): void {
  sessionStorage.setItem(DB_KEY, JSON.stringify(db))
}

export function resetDb(): void {
  sessionStorage.removeItem(DB_KEY)
  sessionStorage.removeItem(SESSION_KEY)
  db = createSeed()
}

/** Stands in for the HTTP-only session cookie that Laravel sets. */
export const session = {
  get userId(): string | null {
    return sessionStorage.getItem(SESSION_KEY)
  },
  start(userId: string): void {
    sessionStorage.setItem(SESSION_KEY, userId)
  },
  end(): void {
    sessionStorage.removeItem(SESSION_KEY)
  },
}
