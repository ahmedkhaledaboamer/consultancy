import {
  BookOpenTextIcon, BriefcaseBusinessIcon, CalendarClockIcon, CalendarDaysIcon, CalendarHeartIcon, ContactRoundIcon, FolderOpenIcon, GavelIcon,
  LandmarkIcon, LayoutDashboardIcon, ListChecksIcon, ReceiptTextIcon, ScaleIcon,
  SettingsIcon, ShieldAlertIcon, TimerIcon, UsersIcon, type LucideIcon,
} from 'lucide-react'
import type { Permission } from '@/lib/permissions'

type NavKey =
  | 'dashboard' | 'clients' | 'conflicts' | 'matters' | 'cases' | 'hearings' | 'deadlines' | 'advocates' | 'documents'
  | 'tasks' | 'timesheets' | 'billing' | 'clientFunds' | 'accounting' | 'hr' | 'myHr' | 'settings'

export interface NavItem {
  key: NavKey
  path: string
  icon: LucideIcon
  permission: Permission
}

export interface NavGroup {
  key: 'overview' | 'practice' | 'work' | 'finance' | 'administration'
  items: NavItem[]
}

export const navigation: NavGroup[] = [
  {
    key: 'overview',
    items: [{ key: 'dashboard', path: '/dashboard', icon: LayoutDashboardIcon, permission: 'dashboard.view' }],
  },
  {
    key: 'practice',
    items: [
      { key: 'clients', path: '/clients', icon: ContactRoundIcon, permission: 'clients.view' },
      { key: 'conflicts', path: '/conflicts', icon: ShieldAlertIcon, permission: 'conflicts.view' },
      { key: 'matters', path: '/matters', icon: BriefcaseBusinessIcon, permission: 'matters.view' },
      { key: 'cases', path: '/cases', icon: GavelIcon, permission: 'cases.view' },
      { key: 'hearings', path: '/hearings', icon: CalendarDaysIcon, permission: 'cases.view' },
      { key: 'deadlines', path: '/deadlines', icon: CalendarClockIcon, permission: 'deadlines.view' },
      { key: 'advocates', path: '/advocates', icon: ScaleIcon, permission: 'advocates.view' },
    ],
  },
  {
    key: 'work',
    items: [
      { key: 'documents', path: '/documents', icon: FolderOpenIcon, permission: 'documents.view' },
      { key: 'tasks', path: '/tasks', icon: ListChecksIcon, permission: 'tasks.view' },
      { key: 'timesheets', path: '/timesheets', icon: TimerIcon, permission: 'time.view' },
      { key: 'myHr', path: '/my-hr', icon: CalendarHeartIcon, permission: 'leave.request' },
    ],
  },
  {
    key: 'finance',
    items: [
      { key: 'billing', path: '/billing', icon: ReceiptTextIcon, permission: 'billing.view' },
      { key: 'clientFunds', path: '/client-funds', icon: LandmarkIcon, permission: 'client_funds.view' },
      { key: 'accounting', path: '/accounting', icon: BookOpenTextIcon, permission: 'accounting.view' },
    ],
  },
  {
    key: 'administration',
    items: [
      { key: 'hr', path: '/hr', icon: UsersIcon, permission: 'hr.view' },
      { key: 'settings', path: '/settings', icon: SettingsIcon, permission: 'settings.view' },
    ],
  },
]

export function visibleNavigation(can: (permission: Permission) => boolean): NavGroup[] {
  return navigation
    .map((group) => ({ ...group, items: group.items.filter((item) => can(item.permission)) }))
    .filter((group) => group.items.length > 0)
}
