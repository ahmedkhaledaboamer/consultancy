import { z } from 'zod'
import { message, optionalDate, optionalMoney, requiredText, text } from '@/lib/validation'
import { DOCUMENT_CATEGORIES, type DocumentCategory, type DocumentDetail, type DocumentInput } from './types'

const days = text.refine((v) => !v || /^[1-9]\d{0,2}$/.test(v), message('wholeNumber'))
const contract = z.object({ parties: text, starts_on: optionalDate, ends_on: optionalDate, renewal_notice_days: days, value: optionalMoney })

export const detailsShape = {
  client_id: requiredText,
  matter_id: text,
  folder_id: text,
  category: requiredText.refine((v) => !v || (DOCUMENT_CATEGORIES as readonly string[]).includes(v), message('required')),
  confidential: z.boolean(),
  has_contract: z.boolean(),
  contract,
}

type ContractForm = { has_contract: boolean; contract: z.infer<typeof contract> }

/** Parties and the start date are needed once there are contract terms at all. */
export function checkContract({ has_contract, contract: terms }: ContractForm, context: z.RefinementCtx) {
  if (!has_contract) return
  for (const field of ['parties', 'starts_on'] as const) {
    if (!terms[field]) context.addIssue({ code: 'custom', path: ['contract', field], message: message('required') })
  }
}

export const documentSchema = z.object({ title: requiredText, ...detailsShape }).superRefine(checkContract)
export type DocumentForm = z.infer<typeof documentSchema>

export const EMPTY_CONTRACT = { parties: '', starts_on: '', ends_on: '', renewal_notice_days: '', value: '' }

export const toInput = ({ has_contract, contract: terms, category, ...values }: Omit<DocumentForm, 'title'> & { title: string }): DocumentInput => ({
  ...values,
  category: category as DocumentCategory,
  contract: category === 'contract' && has_contract ? terms : null,
})

export const documentDefaults = (document: DocumentDetail, title: string, parties: string): DocumentForm => ({
  title,
  client_id: document.client.id,
  matter_id: document.matter?.id ?? '',
  folder_id: document.folder?.id ?? '',
  category: document.category,
  confidential: document.confidential,
  has_contract: document.contract !== null,
  contract: document.contract
    ? {
        parties,
        starts_on: document.contract.starts_on,
        ends_on: document.contract.ends_on ?? '',
        renewal_notice_days: document.contract.renewal_notice_days?.toString() ?? '',
        value: document.contract.value ?? '',
      }
    : EMPTY_CONTRACT,
})
