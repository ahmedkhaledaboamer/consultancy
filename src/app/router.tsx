import { lazy, Suspense, type ReactNode } from 'react'
import { createBrowserRouter, Navigate, Outlet, type RouteObject } from 'react-router'
import { NotFoundState, PageLoader } from '@/components/common/states'
import { AuthLayout } from '@/features/auth/components/auth-layout'
import type { Permission } from '@/lib/permissions'
import { HomeRedirect, RequireAuth, RequirePermission } from './guards'
import { CrashPage } from './pages'

// Somebody who signs in does not need the menus yet, and somebody who is signed in does not need the login form.
const AppShell = lazy(() => import('@/components/layout/app-shell').then((module) => ({ default: module.AppShell })))
const PortalShell = lazy(() => import('@/components/layout/portal-shell').then((module) => ({ default: module.PortalShell })))
const LoginPage = lazy(() => import('@/features/auth/pages/login-page').then((module) => ({ default: module.LoginPage })))
const TwoFactorPage = lazy(() => import('@/features/auth/pages/two-factor-page').then((module) => ({ default: module.TwoFactorPage })))
const ForgotPasswordPage = lazy(() =>
  import('@/features/auth/pages/forgot-password-page').then((module) => ({ default: module.ForgotPasswordPage })),
)

const DashboardPage = lazy(() =>
  import('@/features/dashboard/dashboard-page').then((module) => ({ default: module.DashboardPage })),
)

const ClientsPage = lazy(() =>
  import('@/features/clients/pages/clients-page').then((module) => ({ default: module.ClientsPage })),
)
const ClientFormPage = lazy(() =>
  import('@/features/clients/pages/client-form-page').then((module) => ({ default: module.ClientFormPage })),
)
const ClientPage = lazy(() =>
  import('@/features/clients/pages/client-page').then((module) => ({ default: module.ClientPage })),
)
const ConflictsPage = lazy(() =>
  import('@/features/conflicts/pages/conflicts-page').then((module) => ({ default: module.ConflictsPage })),
)
const ConflictCheckPage = lazy(() =>
  import('@/features/conflicts/pages/conflict-check-page').then((module) => ({ default: module.ConflictCheckPage })),
)
const MattersPage = lazy(() =>
  import('@/features/matters/pages/matters-page').then((module) => ({ default: module.MattersPage })),
)
const MatterSetupPage = lazy(() =>
  import('@/features/matters/pages/matter-setup-page').then((module) => ({ default: module.MatterSetupPage })),
)
const MatterPage = lazy(() =>
  import('@/features/matters/pages/matter-page').then((module) => ({ default: module.MatterPage })),
)
const DocumentsPage = lazy(() => import('@/features/documents/pages/documents-page').then((module) => ({ default: module.DocumentsPage })))
const DocumentPage = lazy(() => import('@/features/documents/pages/document-page').then((module) => ({ default: module.DocumentPage })))
const TemplatesPage = lazy(() => import('@/features/documents/pages/templates-page').then((module) => ({ default: module.TemplatesPage })))
const TasksPage = lazy(() => import('@/features/tasks/pages/tasks-page').then((module) => ({ default: module.TasksPage })))
const TaskPage = lazy(() => import('@/features/tasks/pages/task-page').then((module) => ({ default: module.TaskPage })))
const TimesheetsPage = lazy(() => import('@/features/time/pages/timesheets-page').then((module) => ({ default: module.TimesheetsPage })))
const BillingPage = lazy(() => import('@/features/billing/pages/billing-page').then((module) => ({ default: module.BillingPage })))
const InvoicePage = lazy(() => import('@/features/billing/pages/invoice-page').then((module) => ({ default: module.InvoicePage })))
const NewInvoicePage = lazy(() => import('@/features/billing/pages/invoice-form-page').then((module) => ({ default: module.NewInvoicePage })))
const EditInvoicePage = lazy(() => import('@/features/billing/pages/invoice-form-page').then((module) => ({ default: module.EditInvoicePage })))
const QuotationPage = lazy(() => import('@/features/billing/pages/quotation-page').then((module) => ({ default: module.QuotationPage })))
const NewQuotationPage = lazy(() => import('@/features/billing/pages/quotation-form-page').then((module) => ({ default: module.NewQuotationPage })))
const EditQuotationPage = lazy(() => import('@/features/billing/pages/quotation-form-page').then((module) => ({ default: module.EditQuotationPage })))
const InvoicePrintPage = lazy(() => import('@/features/billing/pages/print-pages').then((module) => ({ default: module.InvoicePrintPage })))
const EInvoicePage = lazy(() => import('@/features/einvoicing/pages/e-invoice-page').then((module) => ({ default: module.EInvoicePage })))
const CreditNotePage = lazy(() => import('@/features/billing/pages/print-pages').then((module) => ({ default: module.CreditNotePage })))
const ReceiptPage = lazy(() => import('@/features/billing/pages/print-pages').then((module) => ({ default: module.ReceiptPage })))
const FundsPage = lazy(() => import('@/features/funds/pages/funds-page').then((module) => ({ default: module.FundsPage })))
const LedgerPage = lazy(() => import('@/features/funds/pages/ledger-page').then((module) => ({ default: module.LedgerPage })))
const StatementPage = lazy(() => import('@/features/funds/pages/statement-page').then((module) => ({ default: module.StatementPage })))
const CasesPage = lazy(() =>
  import('@/features/cases/pages/cases-page').then((module) => ({ default: module.CasesPage })),
)
const CaseFormPage = lazy(() =>
  import('@/features/cases/pages/case-form-page').then((module) => ({ default: module.CaseFormPage })),
)
const CasePage = lazy(() =>
  import('@/features/cases/pages/case-page').then((module) => ({ default: module.CasePage })),
)
const HearingsPage = lazy(() =>
  import('@/features/hearings/pages/hearings-page').then((module) => ({ default: module.HearingsPage })),
)
const HearingFormPage = lazy(() =>
  import('@/features/hearings/pages/hearing-form-page').then((module) => ({ default: module.HearingFormPage })),
)
const HearingPage = lazy(() =>
  import('@/features/hearings/pages/hearing-page').then((module) => ({ default: module.HearingPage })),
)
const HearingsPrintPage = lazy(() =>
  import('@/features/hearings/pages/hearings-print-page').then((module) => ({ default: module.HearingsPrintPage })),
)
const DeadlinesPage = lazy(() =>
  import('@/features/deadlines/pages/deadlines-page').then((module) => ({ default: module.DeadlinesPage })),
)
const DeadlineFormPage = lazy(() =>
  import('@/features/deadlines/pages/deadline-form-page').then((module) => ({ default: module.DeadlineFormPage })),
)
const DeadlinePage = lazy(() =>
  import('@/features/deadlines/pages/deadline-page').then((module) => ({ default: module.DeadlinePage })),
)
const DeadlineRulesPage = lazy(() =>
  import('@/features/deadlines/pages/rules-page').then((module) => ({ default: module.DeadlineRulesPage })),
)
const AdvocatesPage = lazy(() =>
  import('@/features/advocates/pages/advocates-page').then((module) => ({ default: module.AdvocatesPage })),
)
const AdvocateFormPage = lazy(() =>
  import('@/features/advocates/pages/advocate-form-page').then((module) => ({ default: module.AdvocateFormPage })),
)
const AdvocatePage = lazy(() =>
  import('@/features/advocates/pages/advocate-page').then((module) => ({ default: module.AdvocatePage })),
)
const AccountingPage = lazy(() => import('@/features/accounting/pages/accounting-page').then((module) => ({ default: module.AccountingPage })))
const AccountPage = lazy(() => import('@/features/accounting/pages/account-page').then((module) => ({ default: module.AccountPage })))
const EntryPage = lazy(() => import('@/features/accounting/pages/entry-page').then((module) => ({ default: module.EntryPage })))
const NewEntryPage = lazy(() => import('@/features/accounting/pages/entry-form-page').then((module) => ({ default: module.NewEntryPage })))
const EditEntryPage = lazy(() => import('@/features/accounting/pages/entry-form-page').then((module) => ({ default: module.EditEntryPage })))
const ReportPrintPage = lazy(() => import('@/features/accounting/pages/report-print-page').then((module) => ({ default: module.ReportPrintPage })))
const HrPage = lazy(() => import('@/features/hr/pages/hr-page').then((module) => ({ default: module.HrPage })))
const EmployeePage = lazy(() => import('@/features/hr/pages/employee-page').then((module) => ({ default: module.EmployeePage })))
const EmployeeFormPage = lazy(() => import('@/features/hr/pages/employee-form-page').then((module) => ({ default: module.EmployeeFormPage })))
const PayrollPage = lazy(() => import('@/features/hr/pages/payroll-page').then((module) => ({ default: module.PayrollPage })))
const PayslipPage = lazy(() => import('@/features/hr/pages/payslip-page').then((module) => ({ default: module.PayslipPage })))
const MyPayslipPage = lazy(() => import('@/features/hr/pages/payslip-page').then((module) => ({ default: module.MyPayslipPage })))
const MyHrPage = lazy(() => import('@/features/hr/pages/my-hr-page').then((module) => ({ default: module.MyHrPage })))
const SettingsPage = lazy(() => import('@/features/settings/pages/settings-page').then((module) => ({ default: module.SettingsPage })))
const FirmFormPage = lazy(() => import('@/features/settings/pages/firm-form-page').then((module) => ({ default: module.FirmFormPage })))
const TemplateFormPage = lazy(() => import('@/features/settings/pages/template-form-page').then((module) => ({ default: module.TemplateFormPage })))
const PortalHomePage = lazy(() => import('@/features/portal/pages/portal-home-page').then((module) => ({ default: module.PortalHomePage })))
const PortalMattersPage = lazy(() => import('@/features/portal/pages/portal-list-pages').then((module) => ({ default: module.PortalMattersPage })))
const PortalDocumentsPage = lazy(() => import('@/features/portal/pages/portal-list-pages').then((module) => ({ default: module.PortalDocumentsPage })))
const PortalInvoicesPage = lazy(() => import('@/features/portal/pages/portal-list-pages').then((module) => ({ default: module.PortalInvoicesPage })))
const PortalMatterPage = lazy(() => import('@/features/portal/pages/portal-matter-page').then((module) => ({ default: module.PortalMatterPage })))
const PortalInvoicePage = lazy(() => import('@/features/portal/pages/portal-invoice-page').then((module) => ({ default: module.PortalInvoicePage })))
const PortalInvoicePrintPage = lazy(() => import('@/features/portal/pages/portal-invoice-print-page').then((module) => ({ default: module.PortalInvoicePrintPage })))

const guardedRoute = (path: string, permission: Permission, page: ReactNode): RouteObject => ({
  path,
  element: <RequirePermission permission={permission}>{page}</RequirePermission>,
})

export const routes: RouteObject[] = [
  {
    errorElement: <CrashPage />,
    children: [
      {
        element: <AuthLayout />,
        children: [
          { path: '/login', element: <LoginPage /> },
          { path: '/two-factor', element: <TwoFactorPage /> },
          { path: '/forgot-password', element: <ForgotPasswordPage /> },
        ],
      },
      {
        element: <RequireAuth />,
        children: [
          { index: true, element: <HomeRedirect /> },
          {
            path: '/portal',
            element: (
              <RequirePermission permission="portal.view">
                <PortalShell />
              </RequirePermission>
            ),
            children: [
              { index: true, element: <PortalHomePage /> },
              { path: 'matters', element: <PortalMattersPage /> },
              { path: 'matters/:id', element: <PortalMatterPage /> },
              { path: 'documents', element: <PortalDocumentsPage /> },
              { path: 'invoices', element: <PortalInvoicesPage /> },
              { path: 'invoices/:id', element: <PortalInvoicePage /> },
              { path: '*', element: <NotFoundState /> },
            ],
          },
          // Paper documents have no menus around them.
          {
            element: <Suspense fallback={<PageLoader />}><Outlet /></Suspense>,
            children: [
              guardedRoute('/billing/invoices/:id/print', 'billing.view', <InvoicePrintPage />),
              guardedRoute('/billing/credit-notes/:id', 'billing.view', <CreditNotePage />),
              guardedRoute('/billing/receipts/:id', 'billing.view', <ReceiptPage />),
              guardedRoute('/client-funds/statement', 'client_funds.view', <StatementPage />),
              guardedRoute('/accounting/reports/print', 'accounting.view', <ReportPrintPage />),
              guardedRoute('/hr/payroll/:id/payslips/:employee', 'hr.salaries', <PayslipPage />),
              guardedRoute('/my-hr/payslips/:id', 'leave.request', <MyPayslipPage />),
              guardedRoute('/portal/invoices/:id/print', 'portal.view', <PortalInvoicePrintPage />),
            ],
          },
          // A page for the printer, without the menu and the header.
          guardedRoute('/hearings/print', 'cases.view', <Suspense fallback={<PageLoader />}><HearingsPrintPage /></Suspense>),
          {
            element: <AppShell />,
            children: [
              guardedRoute('/dashboard', 'dashboard.view', <DashboardPage />),
              guardedRoute('/clients', 'clients.view', <ClientsPage />),
              guardedRoute('/clients/new', 'clients.manage', <ClientFormPage />),
              guardedRoute('/clients/:id', 'clients.view', <ClientPage />),
              guardedRoute('/clients/:id/edit', 'clients.manage', <ClientFormPage />),
              guardedRoute('/conflicts', 'conflicts.view', <ConflictsPage />),
              guardedRoute('/conflicts/:id', 'conflicts.view', <ConflictCheckPage />),
              guardedRoute('/matters', 'matters.view', <MattersPage />),
              guardedRoute('/matters/new', 'matters.manage', <MatterSetupPage />),
              guardedRoute('/matters/:id', 'matters.view', <MatterPage />),
              guardedRoute('/matters/:id/setup', 'matters.manage', <MatterSetupPage />),
              guardedRoute('/documents', 'documents.view', <DocumentsPage />),
              guardedRoute('/documents/templates', 'documents.manage', <TemplatesPage />),
              guardedRoute('/documents/:id', 'documents.view', <DocumentPage />),
              guardedRoute('/tasks', 'tasks.view', <TasksPage />),
              guardedRoute('/tasks/:id', 'tasks.view', <TaskPage />),
              guardedRoute('/timesheets', 'time.view', <TimesheetsPage />),
              guardedRoute('/billing', 'billing.view', <BillingPage />),
              { path: '/billing/invoices', element: <Navigate to="/billing" replace /> },
              guardedRoute('/billing/invoices/new', 'billing.manage', <NewInvoicePage />),
              guardedRoute('/billing/invoices/:id', 'billing.view', <InvoicePage />),
              guardedRoute('/billing/invoices/:id/edit', 'billing.manage', <EditInvoicePage />),
              guardedRoute('/billing/e-invoices/:id', 'billing.view', <EInvoicePage />),
              guardedRoute('/billing/quotations/new', 'billing.manage', <NewQuotationPage />),
              guardedRoute('/billing/quotations/:id', 'billing.view', <QuotationPage />),
              guardedRoute('/billing/quotations/:id/edit', 'billing.manage', <EditQuotationPage />),
              guardedRoute('/client-funds', 'client_funds.view', <FundsPage />),
              guardedRoute('/client-funds/:client', 'client_funds.view', <LedgerPage />),
              guardedRoute('/cases', 'cases.view', <CasesPage />),
              guardedRoute('/cases/new', 'cases.manage', <CaseFormPage />),
              guardedRoute('/cases/:id', 'cases.view', <CasePage />),
              guardedRoute('/cases/:id/edit', 'cases.manage', <CaseFormPage />),
              guardedRoute('/hearings', 'cases.view', <HearingsPage />),
              guardedRoute('/hearings/new', 'cases.manage', <HearingFormPage />),
              guardedRoute('/hearings/:id', 'cases.view', <HearingPage />),
              guardedRoute('/hearings/:id/edit', 'cases.manage', <HearingFormPage />),
              guardedRoute('/deadlines', 'deadlines.view', <DeadlinesPage />),
              guardedRoute('/deadlines/new', 'deadlines.manage', <DeadlineFormPage />),
              guardedRoute('/deadlines/rules', 'deadline_rules.manage', <DeadlineRulesPage />),
              guardedRoute('/deadlines/:id', 'deadlines.view', <DeadlinePage />),
              guardedRoute('/advocates', 'advocates.view', <AdvocatesPage />),
              guardedRoute('/advocates/new', 'advocates.manage', <AdvocateFormPage />),
              guardedRoute('/advocates/:id', 'advocates.view', <AdvocatePage />),
              guardedRoute('/advocates/:id/edit', 'advocates.manage', <AdvocateFormPage />),
              guardedRoute('/accounting', 'accounting.view', <AccountingPage />),
              guardedRoute('/accounting/accounts/:id', 'accounting.view', <AccountPage />),
              { path: '/accounting/entries', element: <Navigate to="/accounting?tab=journal" replace /> },
              guardedRoute('/accounting/entries/new', 'accounting.manage', <NewEntryPage />),
              guardedRoute('/accounting/entries/:id', 'accounting.view', <EntryPage />),
              guardedRoute('/accounting/entries/:id/edit', 'accounting.manage', <EditEntryPage />),
              guardedRoute('/hr', 'hr.view', <HrPage />),
              { path: '/hr/employees', element: <Navigate to="/hr" replace /> },
              guardedRoute('/hr/employees/new', 'hr.manage', <EmployeeFormPage />),
              guardedRoute('/hr/employees/:id', 'hr.view', <EmployeePage />),
              guardedRoute('/hr/employees/:id/edit', 'hr.manage', <EmployeeFormPage />),
              guardedRoute('/hr/payroll/:id', 'hr.salaries', <PayrollPage />),
              guardedRoute('/my-hr', 'leave.request', <MyHrPage />),
              guardedRoute('/settings', 'settings.view', <SettingsPage />),
              guardedRoute('/settings/firm/edit', 'settings.manage', <FirmFormPage />),
              guardedRoute('/settings/templates/new', 'settings.manage', <TemplateFormPage />),
              guardedRoute('/settings/templates/:id', 'settings.manage', <TemplateFormPage />),
              { path: '*', element: <NotFoundState /> },
            ],
          },
        ],
      },
    ],
  },
]

export const createRouter = () => createBrowserRouter(routes)
