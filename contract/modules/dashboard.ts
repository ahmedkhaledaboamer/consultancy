import { HIDDEN_ROWS } from '../text'
import type { ContractModule } from '../types'

export const dashboard: ContractModule = {
  name: 'dashboard',
  title: 'Dashboard',
  description: 'Figures and short lists of the first page. A consultant sees their own matters, everybody else the whole firm.',
  sources: ['src/features/dashboard/types.ts', 'src/features/hearings/types.ts', 'src/features/deadlines/types.ts'],
  operations: [
    {
      id: 'dashboardSummary', method: 'get', path: '/dashboard/summary', service: ['dashboardApi.summary'], access: 'dashboard.view',
      summary: 'The figures at the top of the dashboard.',
      matter: 'A consultant only gets figures of matters they work on. Hearings and deadlines count only cases the user may see.',
      ok: { status: 200, one: 'DashboardSummary' },
      rules: [
        'A figure is null when the role lacks its permission: `matters.view`, `cases.view`, `deadlines.view`, `billing.view` or `time.view`.',
        'Upcoming hearings: scheduled within 30 days. Critical deadlines: overdue, or due within 3 days.',
        'Revenue: what was invoiced in the last 30 days less credit notes, before VAT, compared with the 30 days before.',
        'Unbilled time: chargeable entries that are not billed, whatever their approval state.',
      ],
    },
    {
      id: 'dashboardRevenue', method: 'get', path: '/dashboard/revenue', service: ['dashboardApi.revenue'], access: 'billing.view',
      summary: 'Billed and collected amounts of the last 12 months.',
      ok: { status: 200, list: 'RevenueMonth' },
      rules: ['Both amounts are before VAT. A payment counts with the share of the invoice that is not VAT.', 'Twelve rows, oldest first, months without a movement included.'],
    },
    {
      id: 'dashboardHearings', method: 'get', path: '/dashboard/hearings', service: ['dashboardApi.hearings'], access: 'cases.view',
      summary: 'The next 5 scheduled hearings.', matter: HIDDEN_ROWS,
      ok: { status: 200, list: 'HearingListItem' },
    },
    {
      id: 'dashboardDeadlines', method: 'get', path: '/dashboard/deadlines', service: ['dashboardApi.deadlines'], access: 'deadlines.view',
      summary: 'The 5 open deadlines that are due first, overdue ones included.', matter: HIDDEN_ROWS,
      ok: { status: 200, list: 'DeadlineListItem' },
    },
    {
      id: 'dashboardOverdueInvoices', method: 'get', path: '/dashboard/overdue-invoices', service: ['dashboardApi.overdueInvoices'], access: 'billing.view',
      summary: 'The 5 invoices that have been overdue the longest.',
      matter: 'Invoices of confidential matters are included, without any mention of the matter.',
      ok: { status: 200, list: 'OverdueInvoice' },
    },
    {
      id: 'dashboardUnbilledTime', method: 'get', path: '/dashboard/unbilled-time', service: ['dashboardApi.unbilledTime'], access: 'time.view',
      summary: 'The 5 matters with the most unbilled time.',
      matter: 'A consultant gets their own time on their own matters. For a confidential matter the user may not see, the matter and the client are blanked out.',
      ok: { status: 200, list: 'UnbilledMatter' },
    },
  ],
}
