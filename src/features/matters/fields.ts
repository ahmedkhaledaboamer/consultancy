import type { MatterType } from './types'

/** Details that only make sense for one type of matter. */
const OPTIONS = {
  court: ['dubai_first_instance', 'dubai_appeal', 'dubai_cassation', 'dubai_labour', 'rental_disputes', 'difc_courts', 'other'],
  stage: ['pre_action', 'first_instance', 'appeal', 'cassation', 'execution'],
  institution: ['diac', 'arbitrate_ad', 'icc', 'ad_hoc'],
  seat: ['difc', 'dubai', 'abu_dhabi', 'other'],
  contract_type: ['services', 'supply', 'distribution', 'lease', 'sale', 'shareholders', 'other'],
  practice_area: ['corporate', 'commercial', 'employment', 'real_estate', 'regulatory', 'family_wills'],
  deliverable: ['opinion', 'memorandum', 'policy', 'registration', 'ongoing'],
  jurisdiction: ['mainland', 'difc', 'dmcc', 'jafza', 'dafza', 'adgm'],
  legal_form: ['llc', 'fz_llc', 'fzco', 'branch', 'holding'],
} as const

export type OptionField = keyof typeof OPTIONS
export type DetailField = OptionField | 'case_number' | 'claim_amount' | 'contract_value' | 'target_date' | 'proposed_name'

export interface FieldConfig {
  name: DetailField
  kind: 'option' | 'text' | 'reference' | 'money' | 'date'
  required: boolean
}

const option = (name: OptionField): FieldConfig => ({ name, kind: 'option', required: true })

export const TYPE_FIELDS: Record<MatterType, FieldConfig[]> = {
  litigation: [
    option('court'),
    option('stage'),
    { name: 'case_number', kind: 'reference', required: false },
    { name: 'claim_amount', kind: 'money', required: false },
  ],
  arbitration: [
    option('institution'),
    option('seat'),
    { name: 'claim_amount', kind: 'money', required: false },
  ],
  contract: [
    option('contract_type'),
    { name: 'contract_value', kind: 'money', required: false },
    { name: 'target_date', kind: 'date', required: false },
  ],
  advisory: [option('practice_area'), option('deliverable')],
  company_formation: [
    option('jurisdiction'),
    option('legal_form'),
    { name: 'proposed_name', kind: 'text', required: true },
  ],
}

export const fieldOptions = <F extends OptionField>(field: F): (typeof OPTIONS)[F] => OPTIONS[field]

/** Disputes always have someone on the other side. */
export const needsOpponent = (type: MatterType | null) => type === 'litigation' || type === 'arbitration'
