import type { Permission } from '@/lib/permissions'
import type { MatterListItem, RequirementKey } from './types'

/** The page where a missing requirement can be met, if this user may go there. */
export function requirementPath(
  key: RequirementKey,
  matter: Pick<MatterListItem, 'id' | 'client'>,
  can: (permission: Permission) => boolean,
): string | undefined {
  switch (key) {
    case 'setup':
      return can('matters.manage') ? `/matters/${matter.id}/setup` : undefined
    case 'conflict_check':
      return can('conflicts.run') ? `/matters/${matter.id}/setup?step=conflict` : undefined
    case 'client_kyc':
      return can('clients.view') ? `/clients/${matter.client.id}?tab=kyc` : undefined
    default:
      return undefined
  }
}
