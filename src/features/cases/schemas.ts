import { z } from 'zod'
import { fileInput } from '@/features/advocates/schemas'
import { message, optionalMoney, reason, requiredDate, requiredText, text } from '@/lib/validation'
import type { CaseInput, CourtCase, JudgmentInput, LevelInput } from './types'

const optionalNumber = text.refine((v) => !v || /^\d{1,8}$/.test(v), message('wholeNumber'))
const optionalYear = text.refine((v) => !v || /^20\d{2}$/.test(v), message('year'))

export type CaseFormValues = Required<CaseInput>

export const caseSchema: z.ZodType<CaseFormValues, CaseFormValues> = z.object({
  matter_id: requiredText,
  level: requiredText,
  court_id: requiredText,
  circuit_id: text,
  type_id: requiredText,
  client_role: requiredText,
  number: optionalNumber,
  year: optionalYear,
  claim_amount: optionalMoney,
  opponent_ids: z.array(z.string()),
  opposing_counsel: text,
  consultant_id: requiredText,
  advocate_id: text,
})

export const caseDefaults = (row: CourtCase | undefined, matterId: string): CaseFormValues => ({
  matter_id: row?.matter.id ?? matterId,
  level: row?.level ?? 'first_instance',
  court_id: row?.court.id ?? '',
  circuit_id: row?.circuit?.id ?? '',
  type_id: row?.type.id ?? '',
  client_role: row?.client_role ?? 'claimant',
  number: row?.number ?? '',
  year: row?.year ?? '',
  claim_amount: row?.claim_amount ?? '',
  opponent_ids: row?.opponents.map((opponent) => opponent.id) ?? [],
  opposing_counsel: row?.opposing_counsel ?? '',
  consultant_id: row?.consultant.id ?? '',
  advocate_id: row?.advocate?.id ?? '',
})

/** Only the API decides about the advocate, so that value carries nothing but its answer. */
export const filingSchema = z.object({
  number: requiredText.refine((v) => !v || /^\d{1,8}$/.test(v), message('wholeNumber')),
  year: requiredText.refine((v) => !v || /^20\d{2}$/.test(v), message('year')),
  filed_on: requiredDate,
  advocate_id: text,
})

export const closingSchema = z.object({ note: reason })
export const assignSchema = z.object({ advocate_id: requiredText })

export const levelSchema: z.ZodType<LevelInput, LevelInput> = z.object({
  level: requiredText,
  court_id: requiredText,
  circuit_id: text,
})

export const judgmentSchema: z.ZodType<JudgmentInput, JudgmentInput> = z.object({
  issued_on: requiredDate,
  summary: requiredText,
  outcome: requiredText,
  amount_awarded: optionalMoney,
  document: fileInput,
})

export const documentSchema = z.object({ file: fileInput.refine(Boolean, message('file')) })
