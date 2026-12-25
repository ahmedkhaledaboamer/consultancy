import type { DiscountType, LineKind } from '@/features/billing/types'
import { parseHundredths, sum } from './db/money'
import type { DbLine } from './db/types-work'

// The arithmetic of an invoice, in integer fils. Every rounding happens once per line.

/** Reads "1:30", "1.5" or "2" as minutes. Null when it is not a duration of up to 24 hours. */
export function parseDuration(value: unknown): number | null {
  const typed = typeof value === 'string' ? value.trim() : ''
  const clock = /^(\d{1,2}):([0-5]\d)$/.exec(typed)
  const decimal = /^\d{1,2}(\.\d{1,2})?$/.test(typed) ? parseHundredths(typed) : null
  const minutes = clock ? Number(clock[1]) * 60 + Number(clock[2]) : decimal === null ? 0 : Math.round((decimal * 60) / 100)
  return minutes > 0 && minutes <= 1440 ? minutes : null
}

export const toDuration = (minutes: number) => `${Math.trunc(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`

export const timeValue = (minutes: number, rate: number) => Math.round((minutes * rate) / 60)

/** Null when the quantity cannot be read. */
export function grossOf(kind: LineKind, quantity: string, unitPrice: number): number | null {
  if (kind === 'time') {
    const minutes = parseDuration(quantity)
    return minutes === null ? null : timeValue(minutes, unitPrice)
  }
  const hundredths = parseHundredths(quantity)
  return hundredths ? Math.round((hundredths * unitPrice) / 100) : null
}

/** Null when the discount is not valid or is larger than the line. */
export function discountOf(type: DiscountType, value: string, gross: number): number | null {
  if (type === 'none') return 0
  const parsed = parseHundredths(value)
  if (parsed === null) return null
  const discount = type === 'percent' ? Math.round((gross * parsed) / 10_000) : parsed
  return discount <= gross && (type === 'amount' || parsed <= 10_000) ? discount : null
}

export const vatAt = (net: number, rate: number) => Math.round((net * rate) / 10_000)

export type LineDraft = Omit<DbLine, 'id' | 'discount' | 'net' | 'vat'>

/** For values already known to be good. */
export function makeLine(id: string, draft: LineDraft): DbLine {
  const gross = grossOf(draft.kind, draft.quantity, draft.unit_price) ?? 0
  const discount = discountOf(draft.discount_type, draft.discount_value, gross) ?? 0
  const net = gross - discount
  return { ...draft, id, discount, net, vat: vatAt(net, draft.tax_rate) }
}

export function sumLines(lines: DbLine[]): { net: number; vat: number; total: number } {
  const net = sum(lines.map((l) => l.net))
  const vat = sum(lines.map((l) => l.vat))
  return { net, vat, total: net + vat }
}
