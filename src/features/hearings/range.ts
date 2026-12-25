import { addDays, addMonths, weekStart } from '@/lib/dubai-time'
import type { IsoDate } from '@/lib/types'
import type { CalendarView } from './types'

export const HEARING_VIEWS = ['month', 'week', 'day', 'agenda'] as const
export type HearingView = CalendarView | 'agenda'

const AGENDA_DAYS = 28

/** The days a view shows, first and last included. A month also shows the days that complete its weeks. */
export function rangeOf(view: HearingView, date: IsoDate): { from: IsoDate; to: IsoDate } {
  switch (view) {
    case 'month': {
      const from = weekStart(`${date.slice(0, 7)}-01`)
      return { from, to: addDays(from, 41) }
    }
    case 'week': {
      const from = weekStart(date)
      return { from, to: addDays(from, 6) }
    }
    case 'day':
      return { from: date, to: date }
    case 'agenda':
      return { from: date, to: addDays(date, AGENDA_DAYS - 1) }
  }
}

/** One page back or forward. */
export function turn(view: HearingView, date: IsoDate, direction: 1 | -1): IsoDate {
  if (view === 'month') return addMonths(date, direction)
  return addDays(date, direction * { week: 7, day: 1, agenda: AGENDA_DAYS }[view])
}
