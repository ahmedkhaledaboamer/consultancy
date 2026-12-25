import { accounting } from './modules/accounting'
import { advocates } from './modules/advocates'
import { auth } from './modules/auth'
import { billing } from './modules/billing'
import { cases } from './modules/cases'
import { clients } from './modules/clients'
import { conflicts } from './modules/conflicts'
import { dashboard } from './modules/dashboard'
import { deadlines } from './modules/deadlines'
import { documents } from './modules/documents'
import { einvoicing } from './modules/einvoicing'
import { funds } from './modules/funds'
import { hearings } from './modules/hearings'
import { hr } from './modules/hr'
import { matters } from './modules/matters'
import { notifications } from './modules/notifications'
import { portal } from './modules/portal'
import { search } from './modules/search'
import { settings } from './modules/settings'
import { tasks } from './modules/tasks'
import { time } from './modules/time'
import type { ContractModule } from './types'

/** The sections of API-CONTRACT.md and the tags of openapi.yaml, in this order. */
export const modules: ContractModule[] = [
  auth, dashboard, clients, conflicts, matters, documents, tasks, time, billing, einvoicing, funds, cases, hearings, deadlines, advocates,
  accounting, hr, portal, settings, search, notifications,
]
