import { as, send } from '../harness'

export default async function dashboard() {
  for (const role of ['partner', 'admin', 'consultant', 'accountant', 'hr'] as const) {
    as(role)
    await send('dashboardSummary')
  }
  for (const role of ['partner', 'accountant'] as const) {
    as(role)
    await send('dashboardRevenue')
    await send('dashboardOverdueInvoices')
    await send('dashboardUnbilledTime')
  }
  for (const role of ['partner', 'consultant'] as const) {
    as(role)
    await send('dashboardHearings')
    await send('dashboardDeadlines')
  }
}
