import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import * as format from '@/lib/format'
import type { LocalizedText } from '@/lib/types'

/** Formatters bound to the current language. */
export function useFormat() {
  const { i18n } = useTranslation()
  const language: format.Language = i18n.language === 'ar' ? 'ar' : 'en'
  return useMemo(
    () => ({
      language,
      isRtl: language === 'ar',
      money: (v: string) => format.formatMoney(v, language),
      amount: (v: string) => format.formatAmount(v, language),
      number: (v: number | string) => format.formatNumber(v, language),
      compact: (v: number) => format.formatCompact(v, language),
      percent: (v: string) => format.formatPercent(v, language),
      weekday: (v: string) => format.formatWeekday(v, language),
      date: (v: string) => format.formatDate(v, language),
      dateTime: (v: string) => format.formatDateTime(v, language),
      dateTimeFull: (v: string) => format.formatDateTimeFull(v, language),
      country: (code: string) => format.formatCountry(code, language),
      month: (v: string, style: 'short' | 'long' = 'short') => format.formatMonth(v, language, style),
      text: (v: LocalizedText) => format.localize(v, language),
    }),
    [language],
  )
}
