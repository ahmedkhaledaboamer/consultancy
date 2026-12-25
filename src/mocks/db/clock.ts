/** Dates in the demo data are relative to today, so the demo never goes stale. */
const DAY_MS = 86_400_000

/** Today's calendar date in Dubai, `YYYY-MM-DD`. */
export function today(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai' }).format(new Date())
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10)
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS)
}

/** Moves Saturday and Sunday to Monday (the UAE working week is Monday to Friday). */
export function toWorkday(date: string): string {
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay()
  return addDays(date, weekday === 6 ? 2 : weekday === 0 ? 1 : 0)
}

/** The current moment in Dubai, ISO 8601 with offset. */
export function nowIso(): string {
  return `${new Date(Date.now() + 4 * 3_600_000).toISOString().slice(0, 19)}+04:00`
}
