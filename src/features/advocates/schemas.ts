import { z } from 'zod'
import { email, message, money, optionalMoney, phone, requiredDate, requiredText } from '@/lib/validation'
import type { Advocate, AdvocateInput, AgreementInput, PaymentInput } from './types'

export const fileInput = z.custom<File | null>()
const list = z.array(z.string()).min(1, message('required'))

export const advocateSchema: z.ZodType<AdvocateInput, AdvocateInput> = z.object({
  name_en: requiredText,
  name_ar: requiredText,
  firm_en: requiredText,
  firm_ar: requiredText,
  licence_number: requiredText,
  authority_id: requiredText,
  licence_expires_on: requiredDate,
  court_ids: list,
  languages: list,
  phone,
  email,
  address: requiredText,
})

export function advocateDefaults(advocate: Advocate | undefined, language: 'en' | 'ar'): AdvocateInput {
  const profile = advocate?.profile
  return {
    name_en: advocate?.name.en ?? '',
    name_ar: advocate?.name.ar ?? '',
    firm_en: advocate?.firm.en ?? '',
    firm_ar: advocate?.firm.ar ?? '',
    licence_number: profile?.licence_number ?? '',
    authority_id: profile?.authority.id ?? '',
    licence_expires_on: advocate?.licence?.expires_on ?? '',
    court_ids: profile?.court_ids ?? [],
    languages: profile?.languages ?? ['ar'],
    phone: profile?.phone ?? '',
    email: profile?.email ?? '',
    address: profile?.address[language] ?? '',
  }
}

export const agreementSchema: z.ZodType<AgreementInput, AgreementInput> = z
  .object({
    case_id: requiredText,
    basis: requiredText,
    rate: optionalMoney,
    stages: z.array(z.object({ level: z.string(), amount: optionalMoney })),
    signed_on: requiredDate,
    document: fileInput,
  })
  .superRefine((values, context) => {
    const required = (path: (string | number)[]) => context.addIssue({ code: 'custom', path, message: message('required') })
    if (values.basis !== 'per_stage') {
      if (!values.rate) required(['rate'])
      return
    }
    values.stages.forEach((stage, i) => {
      if (!stage.level) required(['stages', i, 'level'])
      if (!stage.amount) required(['stages', i, 'amount'])
    })
  })

export const paymentSchema: z.ZodType<PaymentInput, PaymentInput> = z.object({
  amount: money,
  paid_on: requiredDate,
  method: requiredText,
  reference: requiredText,
})
