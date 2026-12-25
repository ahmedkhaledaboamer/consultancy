import { PERMISSIONS, ROLES, type Permission, type Role } from '@/lib/permissions'
import type { LocalizedText } from '@/lib/types'
import { rolePermissions } from './permissions'

// Which boxes of the permission matrix may be changed, and why the others may not.

const CLIENT: LocalizedText = { en: 'Clients use their portal and nothing else.', ar: 'يستخدم العملاء بوابتهم فقط.' }
const SALARY: LocalizedText = {
  en: 'Fixed, so salaries stay with HR and the partner who approves payroll.', ar: 'ثابتة، لتبقى الرواتب بين الموارد البشرية والشريك الذي يعتمدها.',
}
const LAWYER: LocalizedText = { en: 'Only partners and consultants do this work.', ar: 'هذا العمل للشركاء والمستشارين فقط.' }
const SETTINGS: LocalizedText = {
  en: 'Fixed, so nobody can widen their own access or lock everybody out.', ar: 'ثابتة، حتى لا يوسّع أحد صلاحياته أو يُحرم الجميع من الدخول.',
}
const HOME: LocalizedText = { en: 'The start page of everybody who works here.', ar: 'صفحة البداية لكل العاملين في المكتب.' }

const isLawyerRole = (role: Role) => role === 'partner' || role === 'consultant'

export function lockOf(role: Role, permission: Permission): LocalizedText | null {
  if (role === 'client' || permission === 'portal.view') return CLIENT
  if (permission === 'dashboard.view') return HOME
  if (permission.startsWith('settings.')) return SETTINGS
  if (permission === 'hr.salaries' || permission.startsWith('payroll.')) return SALARY
  return (permission === 'deadlines.verify' || permission === 'time.record') && !isLawyerRole(role) ? LAWYER : null
}

const NEEDS: Partial<Record<Permission, Permission>> = { 'deadline_rules.manage': 'deadlines.view', 'kyc.approve': 'clients.view', 'leave.approve': 'hr.view' }

/** Changing something needs seeing it. */
export function neededBy(permission: Permission): Permission | null {
  const view = `${permission.split('.')[0]}.view` as Permission
  return NEEDS[permission] ?? (view !== permission && PERMISSIONS.includes(view) ? view : null)
}

export const permissionGroups = () =>
  [...new Set(PERMISSIONS.map((p) => p.split('.')[0]!))].map((key) => ({
    key,
    permissions: PERMISSIONS.filter((p) => p.split('.')[0] === key).map((permission) => ({
      key: permission,
      cells: ROLES.map((role) => ({ role, granted: rolePermissions[role].includes(permission), locked: lockOf(role, permission) })),
    })),
  }))
