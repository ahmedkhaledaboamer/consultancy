import type { LocalizedText } from '@/lib/types'
import { db } from './db'
import { addDays } from './db/clock'

// Months of the books. Every module that puts money on a date asks here first.

/** `YYYY-MM` plus or minus some months. */
export function shiftMonth(month: string, by: number): string {
  const [year, number] = month.split('-').map(Number) as [number, number]
  return new Date(Date.UTC(year, number - 1 + by, 1)).toISOString().slice(0, 7)
}
export const lastDay = (month: string) => addDays(`${shiftMonth(month, 1)}-01`, -1)

export const isClosed = (date: string) => db.closedThrough !== null && date.slice(0, 7) <= db.closedThrough

export const CLOSED_PERIOD: LocalizedText = {
  en: 'The books of this month are closed. Use a date in an open month.',
  ar: 'أُقفلت دفاتر هذا الشهر. استخدم تاريخًا في شهر مفتوح.',
}
