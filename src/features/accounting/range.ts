import { dubaiToday } from '@/lib/today'

export const PRESETS = ['month', 'lastMonth', 'quarter', 'year', 'lastYear'] as const
export type Preset = (typeof PRESETS)[number]
export interface Range {
  from: string
  to: string
}

const day = (year: number, month: number, date: number) => new Date(Date.UTC(year, month, date)).toISOString().slice(0, 10)

/** Calendar periods up to today. They only fill the two date fields; what counts is worked out by the API. */
export function presetRange(preset: Preset, today = dubaiToday()): Range {
  const [year, month] = [Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1]
  switch (preset) {
    case 'month': return { from: day(year, month, 1), to: today }
    case 'lastMonth': return { from: day(year, month - 1, 1), to: day(year, month, 0) }
    case 'quarter': return { from: day(year, month - (month % 3), 1), to: today }
    case 'year': return { from: day(year, 0, 1), to: today }
    case 'lastYear': return { from: day(year - 1, 0, 1), to: day(year - 1, 11, 31) }
  }
}
