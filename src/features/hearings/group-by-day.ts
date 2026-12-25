import { dubaiDate } from '@/lib/dubai-time'
import type { IsoDate } from '@/lib/types'
import type { HearingListItem } from './types'

/** Keeps the order of the API, which is by time. */
export function groupByDay(hearings: HearingListItem[]): [IsoDate, HearingListItem[]][] {
  const days = new Map<IsoDate, HearingListItem[]>()
  for (const hearing of hearings) {
    const day = dubaiDate(hearing.starts_at)
    days.set(day, [...(days.get(day) ?? []), hearing])
  }
  return [...days]
}
