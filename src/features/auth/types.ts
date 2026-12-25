import type { Permission, Role } from '@/lib/permissions'
import type { LocalizedText } from '@/lib/types'

export interface User {
  id: string
  name: LocalizedText
  title: LocalizedText
  email: string
  role: Role
  permissions: Permission[]
}

export interface LoginChallenge {
  two_factor_required: true
  challenge_token: string
}

/** Where to go after signing in. It travels in the history state through the login pages. */
export interface ReturnPath {
  from?: string
  /** Set when a session ended. Somebody else who signs in next must not land on this person's page. */
  userId?: string
}
