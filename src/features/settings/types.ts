import type { FirmProfile } from '@/features/billing/types'
import type { Permission, Role } from '@/lib/permissions'
import type { IsoDate, IsoDateTime, LocalizedText, Person } from '@/lib/types'

export const SETTINGS_AREAS = ['users', 'roles', 'tax', 'templates', 'firm'] as const
export type SettingsArea = (typeof SETTINGS_AREAS)[number]

export const USER_STATUSES = ['active', 'invited', 'disabled'] as const
export type UserStatus = (typeof USER_STATUSES)[number]

export interface UserFilters {
  search?: string
  role?: string
  status?: string
  sort?: string
  page?: number
}

export interface UserAccount {
  id: string
  name: LocalizedText
  title: LocalizedText
  email: string
  role: Role
  status: UserStatus
  /** Set for client users only. */
  client: { id: string; name: LocalizedText } | null
  /** Work that stays with this person when the account is deactivated. */
  open_work: { matters: number; tasks: number }
  is_self: boolean
  can: {
    edit: boolean
    change_role: boolean
    deactivate: boolean
    activate: boolean
    /** Why the role or the account cannot be changed. */
    blocked: LocalizedText | null
  }
}

export interface UserInput {
  name_en: string
  name_ar: string
  title_en: string
  title_ar: string
  email: string
  role: string
  client_id: string
}

export interface PermissionCell {
  role: Role
  granted: boolean
  /** Why it cannot be changed. */
  locked: LocalizedText | null
}

export interface PermissionMatrix {
  groups: { key: string; permissions: { key: Permission; cells: PermissionCell[] }[] }[]
  changed_roles: Role[]
  can_edit: boolean
}

export interface TaxRate {
  id: string
  rate: string
  effective_from: IsoDate
  state: 'past' | 'current' | 'planned'
  can_remove: boolean
}

export interface TaxCategoryRates {
  code: string
  name: LocalizedText
  /** Fixed at zero by what the category means. */
  fixed: boolean
  rates: TaxRate[]
}

export interface TaxRateInput {
  category: string
  rate: string
  effective_from: string
}

export interface TemplateItem {
  id: string
  name: LocalizedText
  description: LocalizedText
  category: 'contract' | 'correspondence' | 'other'
  language: 'en' | 'ar'
  active: boolean
  updated: { by: Person; at: IsoDateTime } | null
}

export interface TemplateDetail extends TemplateItem {
  title: string
  paragraphs: string[]
  fields: { key: string; label: LocalizedText }[]
}

export interface TemplateEditInput {
  name_en: string
  name_ar: string
  description_en: string
  description_ar: string
  category: string
  language: string
  title: string
  /** Paragraphs separated by an empty line. */
  text: string
}

export interface FirmInput {
  name_en: string
  name_ar: string
  address_en: string
  address_ar: string
  trn: string
  licence: string
  phone: string
  email: string
  bank_name_en: string
  bank_name_ar: string
  account_name_en: string
  account_name_ar: string
  iban: string
  swift: string
}

export interface FirmSettings extends FirmProfile {
  /** Fields that still hold the stand-in of the demo. */
  placeholders: (keyof FirmInput)[]
}
