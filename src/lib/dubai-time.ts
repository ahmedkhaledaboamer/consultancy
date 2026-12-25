import type { IsoDate, IsoDateTime } from '@/lib/types'

// Hearings happen in Dubai. Nothing here depends on the time zone of the device.

export const DUBAI = 'Asia/Dubai'

const PARTS = new Intl.DateTimeFormat('en-GB', {
  timeZone: DUBAI, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

function parts(value: Date) {
  const found = Object.fromEntries(PARTS.formatToParts(value).map(({ type, value: text }) => [type, text]))
  return { date: `${found.year}-${found.month}-${found.day}`, time: `${found.hour}:${found.minute}` }
}

/** The calendar day in Dubai of a moment, `YYYY-MM-DD`. */
export const dubaiDate = (value: IsoDateTime): IsoDate => parts(new Date(value)).date
/** The time on a clock in Dubai, `HH:mm`. */
export const dubaiTime = (value: IsoDateTime): string => parts(new Date(value)).time
export const todayInDubai = (): IsoDate => parts(new Date()).date

// Calendar days as plain dates. Used to turn the pages of the calendar, never for legal periods.

const DAY = 86_400_000
const toUtc = (date: IsoDate) => Date.parse(`${date}T00:00:00Z`)

export const addDays = (date: IsoDate, days: number): IsoDate => new Date(toUtc(date) + days * DAY).toISOString().slice(0, 10)

export function addMonths(date: IsoDate, months: number): IsoDate {
  const [year, month] = date.split('-').map(Number) as [number, number]
  return new Date(Date.UTC(year, month - 1 + months, 1)).toISOString().slice(0, 10)
}

/** The Monday of the week, as the UAE working week starts on Monday. */
export function weekStart(date: IsoDate): IsoDate {
  const weekday = new Date(toUtc(date)).getUTCDay()
  return addDays(date, -((weekday + 6) % 7))
}

export const isDate = (value: string | null): value is IsoDate =>
  value !== null && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(toUtc(value))
