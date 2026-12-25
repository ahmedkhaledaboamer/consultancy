import { bypass, http, HttpResponse, type HttpHandler } from 'msw'
import type { Role } from '@/lib/permissions'
import { db, session } from './db'
import { accountingHandlers } from './handlers/accounting'
import { advocateHandlers } from './handlers/advocates'
import { authHandlers } from './handlers/auth'
import { billingHandlers } from './handlers/billing'
import { caseHandlers } from './handlers/cases'
import { clientHandlers } from './handlers/clients'
import { conflictHandlers } from './handlers/conflicts'
import { dashboardHandlers } from './handlers/dashboard'
import { deadlineHandlers } from './handlers/deadlines'
import { documentHandlers } from './handlers/documents'
import { eInvoicingHandlers } from './handlers/einvoicing'
import { fundHandlers } from './handlers/funds'
import { hearingHandlers } from './handlers/hearings'
import { hrHandlers } from './handlers/hr'
import { matterHandlers } from './handlers/matters'
import { notificationHandlers } from './handlers/notifications'
import { portalHandlers } from './handlers/portal'
import { scenarioHandlers } from './handlers/scenarios'
import { searchHandlers } from './handlers/search'
import { settingsHandlers } from './handlers/settings'
import { supplierInvoiceHandlers } from './handlers/supplier-invoices'
import { taskHandlers } from './handlers/tasks'
import { timeHandlers } from './handlers/time'
import { url } from './http'

/**
 * The parts of the API that can move to the real server on their own. The names are the ones used in
 * VITE_REAL_MODULES and the tags of openapi.yaml. A new module is added here and in handlers/index.ts.
 */
export const mockModules = {
  auth: authHandlers,
  dashboard: dashboardHandlers,
  clients: clientHandlers,
  conflicts: conflictHandlers,
  matters: matterHandlers,
  documents: documentHandlers,
  tasks: taskHandlers,
  time: timeHandlers,
  billing: billingHandlers,
  einvoicing: eInvoicingHandlers,
  funds: fundHandlers,
  cases: caseHandlers,
  hearings: hearingHandlers,
  deadlines: deadlineHandlers,
  advocates: advocateHandlers,
  accounting: [...accountingHandlers, ...supplierInvoiceHandlers],
  hr: hrHandlers,
  portal: portalHandlers,
  settings: settingsHandlers,
  search: searchHandlers,
  notifications: notificationHandlers,
} satisfies Record<string, HttpHandler[]>

export type MockModule = keyof typeof mockModules

/**
 * With the real API handling the sign-in, the mocks have no session of their own. They follow the real one:
 * the same user if the mock data has them, otherwise the demo account with the same role.
 */
function followRealSession(user: { id: string; role: Role } | null) {
  const match = user && (db.users.find((u) => u.id === user.id) ?? db.users.find((u) => u.demo && u.role === user.role))
  if (match) session.start(match.id)
  else session.end()
}

const passThrough = async (request: Request) => {
  const response = await fetch(bypass(request))
  const signsIn = response.ok && response.status !== 204
  if (signsIn) {
    const { data } = (await response.clone().json()) as { data: { id: string; role: Role } }
    followRealSession(data)
  } else if (response.status === 204 || response.status === 401) followRealSession(null)
  return new HttpResponse(response.body, response)
}

const realSessionHandlers = [
  http.get(url('/auth/me'), ({ request }) => passThrough(request)),
  http.post(url('/auth/two-factor'), ({ request }) => passThrough(request)),
  http.post(url('/auth/logout'), ({ request }) => passThrough(request)),
]

/** The handlers of everything that is not on the real API yet. Requests without a handler go to the network. */
export function handlersFor(realModules: readonly string[]): HttpHandler[] {
  const unknown = realModules.filter((name) => !(name in mockModules))
  if (unknown.length > 0) {
    throw new Error(`VITE_REAL_MODULES has unknown names: ${unknown.join(', ')}. Use: ${Object.keys(mockModules).join(', ')}.`)
  }
  if (realModules.length === 0) return [...scenarioHandlers, ...Object.values(mockModules).flat()]
  // A session cannot be split: the real API only trusts its own, so signing in moves with the first module.
  const real = new Set([...realModules, 'auth'])
  return [
    ...realSessionHandlers,
    ...Object.entries(mockModules).flatMap(([name, rows]) => (real.has(name) ? [] : rows)),
  ]
}
