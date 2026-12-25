import { expect, it } from 'vitest'
import { formatDate, formatDateTime, formatMoney, formatPercent } from './format'

const plain = (text: string) => text.replace(/[\u00a0\u200e\u200f]/g, ' ').trim()

it('formats decimal strings without float rounding', () => {
  // As a float this value would be rounded to ...992.00.
  expect(plain(formatMoney('90071992547409911.23', 'en'))).toBe('AED 90,071,992,547,409,911.23')
})

it('always shows two decimals and uses the Arabic currency symbol', () => {
  expect(plain(formatMoney('1250.5', 'en'))).toBe('AED 1,250.50')
  expect(formatMoney('1250.50', 'ar')).toContain('1,250.50')
  expect(formatMoney('1250.50', 'ar')).toContain('د.إ')
  expect(formatMoney('-1250.50', 'ar')).toMatch(/\u2066-1,250\.50\u2069\s*د\.إ/)
})

it('shows times in Dubai whatever the device time zone', () => {
  // 21:30 UTC is 01:30 the next day in Dubai.
  expect(formatDateTime('2026-03-01T21:30:00Z', 'en')).toMatch(/2 Mar.*01:30/)
})

it('keeps a bare date on its own day', () => {
  expect(formatDate('2026-03-01', 'en')).toMatch(/\b1 Mar 2026/)
  expect(formatDate('2026-03-01', 'ar')).toContain('2026')
})

it('signs percentages', () => {
  expect(formatPercent('12.5', 'en')).toBe('\u2066+12.5%\u2069')
  expect(formatPercent('-3', 'ar')).toBe('\u2066-3%\u2069')
})
