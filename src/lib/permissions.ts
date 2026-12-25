export const ROLES = ['admin', 'partner', 'consultant', 'accountant', 'hr', 'client'] as const
export type Role = (typeof ROLES)[number]

export const PERMISSIONS = [
  'dashboard.view',
  'clients.view',
  'clients.manage',
  /** Approve or reject a client's KYC. */
  'kyc.approve',
  'conflicts.view',
  'conflicts.run',
  /** Settle checks that were referred to a partner. */
  'conflicts.approve',
  'matters.view',
  'matters.manage',
  /** See confidential matters without being on their team. */
  'matters.view_confidential',
  'cases.view',
  'cases.manage',
  /** Replace the advocate or the responsible person of a case, hearing or deadline. */
  'cases.reassign',
  'deadlines.view',
  'deadlines.manage',
  /** Confirm a date. Only for lawyers, so an administrator does not have it. */
  'deadlines.verify',
  'deadline_rules.manage',
  'advocates.view',
  'advocates.manage',
  /** See what every advocate is owed and record payments. */
  'advocates.pay',
  'documents.view',
  'documents.manage',
  /** Open confidential documents without working on their matter. */
  'documents.view_confidential',
  'tasks.view',
  'tasks.manage',
  /** See every task, not only one's own. */
  'tasks.view_all',
  'time.view',
  /** Record one's own time and run a timer. */
  'time.record',
  'time.view_all',
  'time.approve',
  'billing.view',
  'billing.manage',
  /** Issue invoices and credit notes. */
  'billing.approve',
  'client_funds.view',
  'client_funds.manage',
  /** Approve outgoing client money requested by somebody else. */
  'client_funds.approve',
  'accounting.view',
  /** Accounts, journal entries and office expenses. */
  'accounting.manage',
  /** Close a month, and open the last closed one again. */
  'accounting.close',
  /** The staff directory, papers that expire, and leave. Never salaries. */
  'hr.view',
  /** Change employees and see the numbers and files of their papers. */
  'hr.manage',
  /** See salaries and payroll. */
  'hr.salaries',
  'payroll.manage',
  /** Approve a payroll that somebody else prepared. */
  'payroll.approve',
  /** One's own leave and payslips. */
  'leave.request',
  'leave.approve',
  'settings.view',
  'settings.manage',
  'portal.view',
] as const
export type Permission = (typeof PERMISSIONS)[number]
