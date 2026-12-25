import { PERMISSIONS, ROLES, type Permission, type Role } from '@/lib/permissions'
import { db } from './db'

const without = (...excluded: Permission[]) => PERMISSIONS.filter((p) => !excluded.includes(p))

/** What each role may do until an administrator changes it in the settings. */
export const defaultPermissions: Record<Role, readonly Permission[]> = {
  // An administrator runs the system and the office, and sees nobody's salary.
  admin: without(
    'portal.view', 'time.record', 'deadlines.verify', 'hr.manage', 'hr.salaries', 'payroll.manage', 'payroll.approve', 'leave.approve',
  ),
  // The second person for payroll, and for the leave of HR itself.
  partner: without('portal.view', 'hr.manage', 'payroll.manage', 'settings.view', 'settings.manage'),
  consultant: [
    'dashboard.view', 'clients.view', 'clients.manage', 'conflicts.view', 'conflicts.run', 'matters.view',
    'matters.manage', 'cases.view', 'cases.manage', 'deadlines.view', 'deadlines.manage', 'deadlines.verify',
    'advocates.view', 'documents.view', 'documents.manage', 'tasks.view', 'tasks.manage', 'time.view', 'time.record', 'leave.request',
  ],
  accountant: [
    'dashboard.view', 'clients.view', 'matters.view', 'time.view', 'time.view_all', 'billing.view', 'billing.manage',
    'client_funds.view', 'client_funds.manage', 'accounting.view', 'accounting.manage', 'advocates.view', 'advocates.pay',
    'documents.view', 'leave.request',
  ],
  hr: ['dashboard.view', 'hr.view', 'hr.manage', 'hr.salaries', 'payroll.manage', 'leave.request', 'leave.approve'],
  client: ['portal.view'],
}

/**
 * The server decides what a role may do. The UI only reads `user.permissions`. Read afresh every time, so a
 * change in the settings takes effect with the next request.
 */
export const rolePermissions = Object.defineProperties(
  {},
  Object.fromEntries(ROLES.map((role) => [role, { enumerable: true, get: () => db.rolePermissions[role] ?? defaultPermissions[role] }])),
) as Record<Role, readonly Permission[]>
