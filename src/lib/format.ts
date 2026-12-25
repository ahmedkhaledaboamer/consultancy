import type { IsoDate, IsoDateTime, LocalizedText, Money } from '@/lib/types'

export type Language = 'en' | 'ar'

const TIME_ZONE = 'Asia/Dubai'
// UAE business documents use Western digits and the Gregorian calendar in both languages.
const LOCALES: Record<Language, string> = {
  en: 'en-AE-u-nu-latn-ca-gregory',
  ar: 'ar-AE-u-nu-latn-ca-gregory',
}

/** Formats a decimal string without converting it to a float. */
export function formatMoney(value: Money, language: Language): string {
  return new Intl.NumberFormat(LOCALES[language], {
    style: 'currency',
    currency: 'AED',
    currencyDisplay: language === 'ar' ? 'symbol' : 'code',
  })
    .format(value as Intl.StringNumericLiteral)
    // A negative amount is kept in one piece, or the currency would change sides in Arabic.
    .replace(/\u200e(-[\d.,]+)/, '\u2066$1\u2069')
}

/** An amount without its currency, for tables that name the currency once. */
export function formatAmount(value: Money, language: Language): string {
  return new Intl.NumberFormat(LOCALES[language], { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value as Intl.StringNumericLiteral)
}

export function formatNumber(value: number | string, language: Language): string {
  return new Intl.NumberFormat(LOCALES[language], { maximumFractionDigits: 2 }).format(
    value as Intl.StringNumericLiteral,
  )
}

/** For axis ticks only. */
export function formatCompact(value: number, language: Language): string {
  return new Intl.NumberFormat(LOCALES[language], {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value)
}

export function formatPercent(value: string, language: Language): string {
  const formatted = new Intl.NumberFormat(LOCALES[language], {
    maximumFractionDigits: 1,
    signDisplay: 'exceptZero',
  }).format(value as Intl.StringNumericLiteral)
  // Isolated so the sign stays on the left inside Arabic text.
  return `\u2066${formatted.replace(/\u200e|\u200f|\u061c/g, '')}%\u2069`
}

function toDate(value: IsoDate | IsoDateTime): Date {
  // A bare date is a calendar day in Dubai, so pin it to midday there.
  return new Date(value.length === 10 ? `${value}T12:00:00+04:00` : value)
}

export function formatDate(value: IsoDate | IsoDateTime, language: Language): string {
  return new Intl.DateTimeFormat(LOCALES[language], {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: TIME_ZONE,
  }).format(toDate(value))
}

/** "Mon 21", for the columns of a week. */
export function formatWeekday(value: IsoDate, language: Language): string {
  return new Intl.DateTimeFormat(LOCALES[language], { weekday: 'short', day: 'numeric', timeZone: TIME_ZONE }).format(toDate(value))
}

export function formatDateTime(value: IsoDateTime, language: Language): string {
  return new Intl.DateTimeFormat(LOCALES[language], {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: TIME_ZONE,
  }).format(toDate(value))
}

/** For records of the past, where the year matters more than the weekday. */
export function formatDateTimeFull(value: IsoDateTime, language: Language): string {
  return new Intl.DateTimeFormat(LOCALES[language], {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: TIME_ZONE,
  }).format(toDate(value))
}

export function formatCountry(code: string, language: Language): string {
  return new Intl.DisplayNames([LOCALES[language]], { type: 'region' }).of(code) ?? code
}

/** `month` is `YYYY-MM`. */
export function formatMonth(month: string, language: Language, style: 'short' | 'long'): string {
  return new Intl.DateTimeFormat(LOCALES[language], {
    month: style,
    ...(style === 'long' && { year: 'numeric' }),
    timeZone: TIME_ZONE,
  }).format(toDate(`${month}-01`))
}

export function localize(text: LocalizedText, language: Language): string {
  return text[language] || text.en || text.ar
}
