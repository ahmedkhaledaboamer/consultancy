import arAuth from './locales/ar/auth.json'
import arClients from './locales/ar/clients.json'
import arCommon from './locales/ar/common.json'
import arConflicts from './locales/ar/conflicts.json'
import arDashboard from './locales/ar/dashboard.json'
import arMatters from './locales/ar/matters.json'
import arBilling from './locales/ar/billing.json'
import arDocuments from './locales/ar/documents.json'
import arFunds from './locales/ar/funds.json'
import arTasks from './locales/ar/tasks.json'
import arTime from './locales/ar/time.json'
import arAdvocates from './locales/ar/advocates.json'
import arCases from './locales/ar/cases.json'
import arDeadlines from './locales/ar/deadlines.json'
import arHearings from './locales/ar/hearings.json'
import arAccounting from './locales/ar/accounting.json'
import arEInvoicing from './locales/ar/einvoicing.json'
import arHr from './locales/ar/hr.json'
import arPortal from './locales/ar/portal.json'
import arSettings from './locales/ar/settings.json'
import enAuth from './locales/en/auth.json'
import enClients from './locales/en/clients.json'
import enCommon from './locales/en/common.json'
import enConflicts from './locales/en/conflicts.json'
import enDashboard from './locales/en/dashboard.json'
import enMatters from './locales/en/matters.json'
import enBilling from './locales/en/billing.json'
import enDocuments from './locales/en/documents.json'
import enFunds from './locales/en/funds.json'
import enTasks from './locales/en/tasks.json'
import enTime from './locales/en/time.json'
import enAdvocates from './locales/en/advocates.json'
import enCases from './locales/en/cases.json'
import enDeadlines from './locales/en/deadlines.json'
import enHearings from './locales/en/hearings.json'
import enAccounting from './locales/en/accounting.json'
import enEInvoicing from './locales/en/einvoicing.json'
import enHr from './locales/en/hr.json'
import enPortal from './locales/en/portal.json'
import enSettings from './locales/en/settings.json'

export const defaultNS = 'common'

export const resources = {
  en: {
    common: enCommon, auth: enAuth, dashboard: enDashboard, clients: enClients, conflicts: enConflicts, matters: enMatters,
    billing: enBilling, documents: enDocuments, funds: enFunds, tasks: enTasks, time: enTime,
    advocates: enAdvocates, cases: enCases, deadlines: enDeadlines, hearings: enHearings,
    accounting: enAccounting, einvoicing: enEInvoicing, hr: enHr, portal: enPortal, settings: enSettings,
  },
  ar: {
    common: arCommon, auth: arAuth, dashboard: arDashboard, clients: arClients, conflicts: arConflicts, matters: arMatters,
    billing: arBilling, documents: arDocuments, funds: arFunds, tasks: arTasks, time: arTime,
    advocates: arAdvocates, cases: arCases, deadlines: arDeadlines, hearings: arHearings,
    accounting: arAccounting, einvoicing: arEInvoicing, hr: arHr, portal: arPortal, settings: arSettings,
  },
} as const
