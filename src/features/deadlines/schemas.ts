import { z } from 'zod'
import { fileInput } from '@/features/advocates/schemas'
import { message, reason, requiredDate, requiredText, text } from '@/lib/validation'
import type { CompletionInput, DatesInput, DeadlineRule, RuleInput } from './types'

/** `method` only decides which fields the form shows. It is not sent. */
export const deadlineSchema = z
  .object({
    case_id: requiredText,
    method: z.enum(['rule', 'hand']),
    trigger_on: requiredDate,
    rule_id: z.string(),
    title: text,
    trigger: text,
    start_on: text,
    due_on: text,
    responsible_id: requiredText,
  })
  .superRefine((values, context) => {
    const needed = values.method === 'rule' ? (['rule_id'] as const) : (['title', 'trigger', 'start_on', 'due_on'] as const)
    for (const field of needed) {
      if (!values[field]) context.addIssue({ code: 'custom', path: [field], message: message('required') })
    }
  })

export const datesSchema: z.ZodType<DatesInput, DatesInput> = z.object({ start_on: requiredDate, due_on: requiredDate, reason })
export const responsibleSchema = z.object({ responsible_id: requiredText })
export const completionSchema: z.ZodType<CompletionInput, CompletionInput> = z.object({ note: text, proof: fileInput })

export const ruleSchema: z.ZodType<RuleInput, RuleInput> = z.object({
  title_en: requiredText,
  title_ar: requiredText,
  event_id: requiredText,
  court_type_id: requiredText,
  days: requiredText.refine((v) => !v || /^[1-9]\d{0,3}$/.test(v), message('wholeNumber')),
  legal_reference: requiredText,
  effective_from: requiredDate,
  effective_to: text,
})

export const ruleDefaults = (rule: DeadlineRule | undefined, language: 'en' | 'ar'): RuleInput => ({
  title_en: rule?.title.en ?? '',
  title_ar: rule?.title.ar ?? '',
  event_id: rule?.event.id ?? '',
  court_type_id: rule?.court_type.id ?? '',
  days: rule ? String(rule.days) : '',
  legal_reference: rule?.legal_reference[language] ?? '',
  effective_from: rule?.effective_from ?? '',
  effective_to: rule?.effective_to ?? '',
})
