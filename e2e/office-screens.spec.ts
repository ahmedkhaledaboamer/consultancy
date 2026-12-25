import { expect, test, type Page } from '@playwright/test'
import { ask, expectAccessible, expectNoSidewaysScroll, open } from './helpers'

type Options = NonNullable<Parameters<typeof open>[2]>
type Role = NonNullable<Options['role']>
const viewports = { desktop: [1440, 1000], tablet: [820, 1180], mobile: [390, 844] } as const

/** Accounting, HR, settings and the client portal, each seen by somebody who works there. */
const PATHS: Record<Role, Record<string, string>> = {
  accountant: {
    'chart of accounts': '/accounting', 'account ledger': '/accounting/accounts/ACC-1110', journal: '/accounting?tab=journal', 'office expenses': '/accounting?tab=expenses',
    'supplier invoices': '/accounting?tab=supplier-invoices',
    'trial balance': '/accounting?tab=reports&report=trial-balance', 'new journal entry': '/accounting/entries/new', 'posted entry': '/accounting/entries/JE-0001',
  },
  partner: {
    'profit and loss': '/accounting?tab=reports&report=profit-loss', 'balance sheet': '/accounting?tab=reports&report=balance-sheet', 'VAT summary': '/accounting?tab=reports&report=vat',
    reconciliation: '/accounting?tab=reports&report=reconciliation', 'closing months': '/accounting?tab=periods', 'printed balance sheet': '/accounting/reports/print?report=balance-sheet',
    'printed trial balance': '/accounting/reports/print?report=trial-balance', 'my leave and payslips': '/my-hr', 'leave to decide': '/hr?tab=leave',
  },
  hr: {
    'HR dashboard': '/dashboard', employees: '/hr', 'document expiry': '/hr?tab=documents', leave: '/hr?tab=leave', payrolls: '/hr?tab=payroll', 'employee details': '/hr/employees/EMP-003',
    'employee documents': '/hr/employees/EMP-003?tab=documents', 'employee leave': '/hr/employees/EMP-003?tab=leave', 'employee salary': '/hr/employees/EMP-003?tab=salary',
    'new employee': '/hr/employees/new', 'edit employee': '/hr/employees/EMP-008/edit',
  },
  admin: {
    users: '/settings', roles: '/settings?tab=roles', 'tax rates': '/settings?tab=tax', 'e-invoicing settings': '/settings?tab=e_invoicing', 'template settings': '/settings?tab=templates', 'firm profile': '/settings?tab=firm',
    'settings history': '/settings?tab=history', 'edit firm': '/settings/firm/edit', 'new template': '/settings/templates/new', 'edit template': '/settings/templates/engagement-en',
  },
  client: { 'portal home': '/portal', 'portal matters': '/portal/matters', 'portal documents': '/portal/documents', 'portal invoices': '/portal/invoices' },
  consultant: { 'own leave as a consultant': '/my-hr' },
}

/** Pages whose address depends on today's date. */
const FOUND: Record<string, { role: Role; from: string; list: string; to: (id: string) => string }> = {
  'draft payroll': { role: 'hr', from: '/hr', list: '/hr/payroll?status=draft', to: (id) => `/hr/payroll/${id}` },
  'paid payroll': { role: 'partner', from: '/hr', list: '/hr/payroll?status=paid', to: (id) => `/hr/payroll/${id}` },
  payslip: { role: 'hr', from: '/hr', list: '/hr/payroll?status=paid', to: (id) => `/hr/payroll/${id}/payslips/EMP-003` },
  'own payslip': { role: 'consultant', from: '/my-hr', list: '/me/payslips', to: (id) => `/my-hr/payslips/${id}` },
  'draft entry': { role: 'accountant', from: '/accounting', list: '/accounting/entries?status=draft', to: (id) => `/accounting/entries/${id}/edit` },
  'automatic entry': { role: 'accountant', from: '/accounting', list: '/accounting/entries?source=invoice', to: (id) => `/accounting/entries/${id}` },
  'portal matter': { role: 'client', from: '/portal', list: '/portal/matters', to: (id) => `/portal/matters/${id}` },
  'portal invoice': { role: 'client', from: '/portal', list: '/portal/invoices', to: (id) => `/portal/invoices/${id}` },
  'printed portal invoice': { role: 'client', from: '/portal', list: '/portal/invoices', to: (id) => `/portal/invoices/${id}/print` },
}

const screens: Record<string, (page: Page, options: Options) => Promise<unknown>> = {
  ...Object.fromEntries(
    Object.entries(PATHS).flatMap(([role, paths]) =>
      Object.entries(paths).map(([name, path]) => [name, (page: Page, options: Options) => open(page, path, { ...options, role: role as Role })])),
  ),
  ...Object.fromEntries(
    Object.entries(FOUND).map(([name, { role, from, list, to }]) => [name, async (page: Page, options: Options) => {
      await open(page, from, { ...options, role })
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      const [first] = await ask<{ id: string }[]>(page, list)
      await page.goto(to(first!.id))
    }]),
  ),
}

for (const language of ['en', 'ar'] as const) {
  for (const theme of ['light', 'dark'] as const) {
    for (const [name, show] of Object.entries(screens)) {
      test(`${name} is accessible and fits every screen in ${language}, ${theme}`, async ({ page }, info) => {
        const problems: string[] = []
        page.on('console', (message) => {
          if (['error', 'warning'].includes(message.type())) problems.push(message.text())
        })
        page.on('pageerror', (error) => problems.push(error.message))
        await show(page, { language, theme })
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
        await expect(page.locator('html')).toHaveAttribute('dir', language === 'ar' ? 'rtl' : 'ltr')
        await expect(page.locator('main [data-slot=skeleton]')).toHaveCount(0)
        for (const [size, [width, height]] of Object.entries(viewports)) {
          await page.setViewportSize({ width, height })
          await expectNoSidewaysScroll(page)
          await expectAccessible(page)
          await page.screenshot({ path: info.outputPath(`${size}.png`), fullPage: true })
        }
        expect(problems).toEqual([])
      })
    }
  }
}

/** Paper is always in both languages, although a page only loads its own at the start. */
const PRINTED = {
  'printed balance sheet': ['Balance sheet', 'الميزانية العمومية', 'Total assets', 'إجمالي الأصول'],
  'own payslip': ['Payslip', 'قسيمة راتب', 'To pay', 'المستحق للدفع'],
  'printed portal invoice': ['Tax Invoice', 'فاتورة ضريبية', 'Balance due', 'الرصيد المستحق'],
}

for (const language of ['en', 'ar'] as const) {
  for (const [name, words] of Object.entries(PRINTED)) {
    test(`${name} has both languages on a page in ${language}`, async ({ page }) => {
      await screens[name]!(page, { language })
      for (const word of words) await expect(page.getByRole('article')).toContainText(word)
    })
  }
}

const EMPTY: Record<string, [Role, RegExp]> = {
  '/accounting?tab=journal': ['accountant', /No entries match/], '/accounting?tab=expenses': ['accountant', /No office expenses match/],
  '/accounting?tab=supplier-invoices': ['accountant', /No supplier invoices match/], '/hr': ['hr', /No employees match/],
  '/hr?tab=leave': ['hr', /No leave requests match/], '/hr?tab=payroll': ['hr', /No payrolls yet/], '/settings': ['admin', /No users match/],
  '/portal/matters': ['client', /There are no matters/], '/portal/documents': ['client', /No documents to show/], '/portal/invoices': ['client', /No invoices to show/],
}

for (const [path, [role, empty]] of Object.entries(EMPTY)) {
  for (const scenario of ['error', 'empty', 'forbidden'] as const) {
    test(`${path} has a ${scenario} state`, async ({ page }) => {
      await open(page, `${path}${path.includes('?') ? '&' : '?'}scenario=${scenario}`, { role })
      const text = { error: 'This could not be loaded', empty, forbidden: 'You do not have access' }[scenario]
      await expect(page.getByText(text).first()).toBeVisible()
      await expectAccessible(page)
    })
  }
}
