import type { Permission } from '@/lib/permissions'
import type { LocalizedText } from '@/lib/types'

export interface RolePermissionsRequest {
  /** Every permission that the role should have, not only the changes. */
  permissions: Permission[]
}

export interface TemplateStatusRequest {
  active: boolean
}

export interface TemplateListMeta {
  /** What may stand between double braces in a text, such as `{{client_name}}`. */
  fields: { key: string; label: LocalizedText }[]
}
