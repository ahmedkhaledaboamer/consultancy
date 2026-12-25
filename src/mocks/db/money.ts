import type { Fils } from './types'

export function toMoney(fils: Fils): string {
  const sign = fils < 0 ? '-' : ''
  const abs = Math.abs(fils)
  return `${sign}${Math.trunc(abs / 100)}.${String(abs % 100).padStart(2, '0')}`
}

export const sum = (values: number[]): number => values.reduce((a, b) => a + b, 0)

/** Reads a decimal string as integer fils (or hundredths). Null when it is not a plain positive amount. */
export function parseHundredths(value: unknown): number | null {
  const match = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(typeof value === 'string' ? value.trim() : '')
  return match ? Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0')) : null
}
