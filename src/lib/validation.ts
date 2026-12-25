import { z } from 'zod'
import type { resources } from '@/i18n/resources'

export type ValidationKey = keyof (typeof resources)['en']['common']['validation']

/** Zod messages are keys of `common:validation`; `useFieldError` translates them. */
export const message = (key: ValidationKey) => key

const EMAIL = z.email()

export const text = z.string().trim()
export const requiredText = text.min(1, message('required'))
export const optionalEmail = text.refine((v) => !v || EMAIL.safeParse(v).success, message('email'))
export const email = requiredText.refine((v) => !v || EMAIL.safeParse(v).success, message('email'))
const isPhone = (v: string) => !v || /^\+?[\d\s()-]{7,20}$/.test(v)
export const optionalPhone = text.refine(isPhone, message('phone'))
export const phone = requiredText.refine(isPhone, message('phone'))
export const requiredDate = requiredText.refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), message('date'))
const isAmount = (v: string) => /^\d{1,12}(\.\d{1,2})?$/.test(v) && /[1-9]/.test(v)
export const isMoney = (v: string) => !v || isAmount(v)
export const optionalMoney = text.refine(isMoney, message('money'))
export const money = requiredText.refine(isMoney, message('money'))
export const optionalDate = text.refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), message('date'))
/** "1:30" or "1.5". The API turns it into minutes. */
export const duration = requiredText.refine((v) => !v || /^\d{1,2}(:[0-5]\d|\.\d{1,2})?$/.test(v), message('duration'))
export const reason = text.min(10, message('reason'))

/** Hundredths of a percent, so ownership adds up without float rounding. Null when it is not a number. */
export function percentHundredths(value: string): number | null {
  const match = /^(\d{1,3})(?:\.(\d{1,2}))?$/.exec(value.trim())
  return match ? Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0')) : null
}
