import { z } from 'zod'
import { message, money, requiredDate, requiredText, text } from '@/lib/validation'
import { DISCOUNT_TYPES, LINE_KINDS, type BillableItem, type InvoiceLine, type LineInput } from './types'
import type { LocalizedText } from '@/lib/types'

const line = z
  .object({
    kind: z.enum(LINE_KINDS),
    source_id: z.string().nullable(),
    description: requiredText,
    quantity: requiredText,
    unit_price: money,
    discount_type: z.enum(DISCOUNT_TYPES),
    discount_value: text,
    tax_category: requiredText,
  })
  .superRefine((value, context) => {
    if (value.discount_type !== 'none' && !value.discount_value) {
      context.addIssue({ code: 'custom', path: ['discount_value'], message: message('required') })
    }
  })
export const linesSchema = z.array(line).min(1)

const place = { client_id: requiredText, matter_id: requiredText, notes: text, lines: z.array(line) }
export const invoiceSchema = z.object({
  ...place,
  supply_date: requiredDate,
  payment_terms_days: requiredText.refine((v) => !v || /^\d{1,3}$/.test(v), message('wholeNumber')),
  payment_means: requiredText,
})
export const quotationSchema = z.object({ ...place, title: requiredText, valid_until: requiredDate })

type Text = (value: LocalizedText) => string

export const lineFromItem = (item: BillableItem, toText: Text): LineInput => ({
  kind: item.kind, source_id: item.source_id, description: toText(item.description), quantity: item.quantity, unit_price: item.unit_price,
  discount_type: 'none', discount_value: '', tax_category: item.tax_category,
})

export const lineFromSaved = (saved: InvoiceLine, toText: Text): LineInput => ({
  kind: saved.kind, source_id: saved.source_id, description: saved.description ? toText(saved.description) : '', quantity: saved.quantity,
  unit_price: saved.unit_price, discount_type: saved.discount_type, discount_value: saved.discount_value, tax_category: saved.tax_category,
})
