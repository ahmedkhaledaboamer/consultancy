import { accountingHandlers } from './accounting'
import { advocateHandlers } from './advocates'
import { authHandlers } from './auth'
import { billingHandlers } from './billing'
import { caseHandlers } from './cases'
import { clientHandlers } from './clients'
import { conflictHandlers } from './conflicts'
import { dashboardHandlers } from './dashboard'
import { deadlineHandlers } from './deadlines'
import { documentHandlers } from './documents'
import { eInvoicingHandlers } from './einvoicing'
import { fundHandlers } from './funds'
import { hearingHandlers } from './hearings'
import { hrHandlers } from './hr'
import { matterHandlers } from './matters'
import { notificationHandlers } from './notifications'
import { portalHandlers } from './portal'
import { scenarioHandlers } from './scenarios'
import { searchHandlers } from './search'
import { settingsHandlers } from './settings'
import { supplierInvoiceHandlers } from './supplier-invoices'
import { taskHandlers } from './tasks'
import { timeHandlers } from './time'

export const handlers = [
  ...scenarioHandlers,
  ...authHandlers,
  ...dashboardHandlers,
  ...clientHandlers,
  ...conflictHandlers,
  ...matterHandlers,
  ...documentHandlers,
  ...taskHandlers,
  ...timeHandlers,
  ...billingHandlers,
  ...eInvoicingHandlers,
  ...fundHandlers,
  ...caseHandlers,
  ...hearingHandlers,
  ...deadlineHandlers,
  ...advocateHandlers,
  ...accountingHandlers,
  ...supplierInvoiceHandlers,
  ...hrHandlers,
  ...portalHandlers,
  ...settingsHandlers,
  ...searchHandlers,
  ...notificationHandlers,
]
