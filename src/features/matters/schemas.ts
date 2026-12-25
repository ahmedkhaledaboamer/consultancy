import { z } from 'zod'
import { isMoney, message, money, optionalMoney, requiredText, text } from '@/lib/validation'
import { TYPE_FIELDS, type DetailField } from './fields'
import { MATTER_TYPES, type FeeAgreement, type FeeInput, type FeeType, type Matter } from './types'

export const detailsSchema = z
  .object({
    type: z.enum(MATTER_TYPES, message('required')),
    title_en: text,
    title_ar: text,
    description: text,
    // Only the fields of the chosen type are checked and sent.
    details: z.record(z.string(), text),
  })
  .refine((v) => v.title_en || v.title_ar, { path: ['title_en'], error: message('oneName'), when: () => true })
  .superRefine((values, context) => {
    for (const { name, kind, required } of TYPE_FIELDS[values.type]) {
      const value = values.details[name] ?? ''
      const add = (key: 'required' | 'money') =>
        context.addIssue({ code: 'custom', path: ['details', name], message: message(key) })
      if (required && !value) add('required')
      else if (kind === 'money' && !isMoney(value)) add('money')
    }
  })
export type DetailsValues = z.infer<typeof detailsSchema>

const ALL_FIELDS = [...new Set(Object.values(TYPE_FIELDS).flatMap((fields) => fields.map((field) => field.name)))]

export const detailsDefaults = (matter: Matter, language: 'en' | 'ar'): DetailsValues => ({
  // Empty until the user chooses; the schema refuses to continue without a type.
  type: (matter.type ?? '') as DetailsValues['type'],
  title_en: matter.title_input.en,
  title_ar: matter.title_input.ar,
  description: matter.description[language],
  details: Object.fromEntries(ALL_FIELDS.map((name) => [name, matter.details[name] ?? ''])),
})

export function detailsInput({ details, ...values }: DetailsValues) {
  const fields = values.type ? TYPE_FIELDS[values.type] : []
  return {
    ...values,
    details: Object.fromEntries(fields.map(({ name }) => [name, details[name] ?? ''])) as Partial<Record<DetailField, string>>,
  }
}

const milestone = z.object({ title: requiredText, amount: money })
export const feeSchema = z.discriminatedUnion(
  'type',
  [
    z.object({ type: z.literal('hourly'), hourly_rate: money, cap: optionalMoney }),
    z.object({ type: z.literal('fixed'), amount: money }),
    z.object({ type: z.literal('milestone'), milestones: z.array(milestone).min(1, message('milestones')) }),
    z.object({
      type: z.literal('retainer'),
      monthly_amount: money,
      hours_included: requiredText.refine((v) => !v || /^[1-9]\d{0,3}$/.test(v), message('wholeNumber')),
    }),
  ],
  message('required'),
)

export type FeeValues = Required<Omit<FeeInput, 'type'>> & { type: FeeType | '' }

export const EMPTY_MILESTONE = { title: '', amount: '' }

export function feeDefaults(fee: FeeAgreement | null, language: 'en' | 'ar'): FeeValues {
  return {
    type: fee?.type ?? '',
    hourly_rate: fee?.type === 'hourly' ? fee.hourly_rate : '',
    cap: fee?.type === 'hourly' ? (fee.cap ?? '') : '',
    amount: fee?.type === 'fixed' ? fee.amount : '',
    monthly_amount: fee?.type === 'retainer' ? fee.monthly_amount : '',
    hours_included: fee?.type === 'retainer' ? String(fee.hours_included) : '',
    milestones: fee?.type === 'milestone' ? fee.milestones.map((m) => ({ title: m.title[language], amount: m.amount })) : [EMPTY_MILESTONE],
  }
}
