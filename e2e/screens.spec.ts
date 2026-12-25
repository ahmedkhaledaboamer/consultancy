import { expect, test, type Page } from '@playwright/test'
import { ask, expectAccessible, expectNoSidewaysScroll, open, openMatter } from './helpers'

const viewports = { desktop: [1440, 1000], tablet: [820, 1180], mobile: [390, 844] } as const

/** Every screen of the clients, matters, work and litigation modules. Matter references depend on today's date, so matters are opened by title. */
const screens: Record<string, (page: Page, options: Parameters<typeof open>[2]) => Promise<unknown>> = {
  clients: (page, options) => open(page, '/clients', options),
  'client form': (page, options) => open(page, '/clients/new', options),
  'edit client': (page, options) => open(page, '/clients/CL-1010/edit', options),
  'client details': (page, options) => open(page, '/clients/CL-1010', options),
  'client contacts': (page, options) => open(page, '/clients/CL-1010?tab=contacts', options),
  'client KYC': (page, options) => open(page, '/clients/CL-1016?tab=kyc', options),
  'client matters': (page, options) => open(page, '/clients/CL-1006?tab=matters', options),
  'client documents': (page, options) => open(page, '/clients/CL-1010?tab=documents', options),
  'client invoices': (page, options) => open(page, '/clients/CL-1006?tab=invoices', options),
  'client activity': (page, options) => open(page, '/clients/CL-1010?tab=activity', options),
  'conflict checks': (page, options) => open(page, '/conflicts', options),
  'conflict result': async (page, options) => {
    await open(page, '/conflicts', options)
    await page.locator('input[name=name]').fill('ابراهيم العنبرى')
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/conflicts\/CC-/)
  },
  matters: (page, options) => open(page, '/matters', options),
  'matters board': async (page, options) => {
    await open(page, '/matters', options)
    await page.getByRole('button', { name: options?.language === 'ar' ? 'لوحة' : 'Board', exact: true }).click()
    await expect(page.locator('section[data-status]')).toHaveCount(5)
  },
  'matter overview': (page, options) => openMatter(page, 'Guardianship advice', options),
  'matter parties': (page, options) => openMatter(page, 'Kitchen staff wage complaint', options, '?tab=parties'),
  'matter activity': (page, options) => openMatter(page, 'Kitchen staff wage complaint', options, '?tab=activity'),
  'matter later tab': (page, options) => openMatter(page, 'Kitchen staff wage complaint', options, '?tab=hearings'),
  ...Object.fromEntries(
    ['documents', 'tasks', 'time', 'billing', 'funds'].map((tab) => [
      `matter ${tab}`,
      (page: Page, options: Parameters<typeof open>[2]) => openMatter(page, 'Unpaid subcontract works', options, `?tab=${tab}`),
    ]),
  ),
  ...Object.fromEntries(
    Object.entries({
      documents: '/documents', templates: '/documents/templates', 'PDF document': '/documents/DOC-0030', 'image document': '/documents/DOC-0029',
      'other document': '/documents/DOC-0013', tasks: '/tasks', 'task details': '/tasks/TSK-0001', 'week grid': '/timesheets', 'time entries': '/timesheets?tab=entries',
      'time approvals': '/timesheets?tab=approvals', invoices: '/billing', quotations: '/billing?tab=quotations', expenses: '/billing?tab=expenses',
      'credit notes': '/billing?tab=credits', 'e-invoices': '/billing?tab=e-invoices', aging: '/billing?tab=aging', 'new invoice': '/billing/invoices/new', 'new quotation': '/billing/quotations/new',
      'fund balances': '/client-funds', 'fund movements': '/client-funds?tab=movements', 'fund approvals': '/client-funds?tab=approvals',
      'fund ledger': '/client-funds/CL-1002', 'fund statement': '/client-funds/statement?client=CL-1004',
    }).map(([name, path]) => [name, (page: Page, options: Parameters<typeof open>[2]) => open(page, path, options)]),
  ),
  // Invoice numbers contain the year, so these are found through the API.
  ...Object.fromEntries(
    Object.entries({ 'draft invoice': ['draft', ''], 'edit invoice': ['draft', '/edit'], 'overdue invoice': ['overdue', ''], 'printed invoice': ['paid', '/print'] }).map(
      ([name, [status, suffix]]) => [
        name,
        async (page: Page, options: Parameters<typeof open>[2]) => {
          await open(page, '/billing', options)
          await expect(page.getByRole('table')).toBeVisible()
          const rows = await ask<{ id: string; status: string }[]>(page, '/billing/invoices?per_page=100')
          await page.goto(`/billing/invoices/${rows.find((row) => row.status === status)!.id}${suffix}`)
        },
      ],
    ),
  ),
  ...Object.fromEntries(
    Object.entries({
      'e-invoice to send': 'status=not_sent&kind=invoice', 'e-invoice of a credit note': 'kind=credit_note', 'pending e-invoice': 'status=pending', 'rejected e-invoice': 'status=rejected',
      'accepted e-invoice': 'status=accepted', 'invoice without e-invoice': 'status=not_required',
    }).map(([name, filter]) => [
      name,
      async (page: Page, options: Parameters<typeof open>[2]) => {
        await open(page, '/billing', options)
        await expect(page.getByRole('table')).toBeVisible()
        const [first] = await ask<{ id: string }[]>(page, `/e-invoices?${filter}`)
        await page.goto(`/billing/e-invoices/${first!.id}`)
      },
    ]),
  ),
  'new matter': (page, options) => open(page, '/matters/new', options),
  ...Object.fromEntries(
    ['details', 'parties', 'conflict', 'team', 'fees', 'review'].map((step) => [
      `wizard ${step}`,
      (page: Page, options: Parameters<typeof open>[2]) => openMatter(page, 'Joint venture term sheet', options, `/setup?step=${step}`),
    ]),
  ),
  'matter hearings': (page, options) => openMatter(page, 'Cargo damage claim', options, '?tab=hearings'),
  ...Object.fromEntries(Object.entries({
    cases: '/cases',
    'case form': '/cases/new',
    'edit case': '/cases/CASE-008/edit',
    'case overview': '/cases/CASE-002',
    'case hearings': '/cases/CASE-002?tab=hearings',
    'case judgments': '/cases/CASE-002?tab=judgments',
    'case deadlines': '/cases/CASE-008?tab=deadlines',
    'case documents': '/cases/CASE-002?tab=documents',
    'case advocate': '/cases/CASE-008?tab=advocate',
    'case activity': '/cases/CASE-002?tab=activity',
    'hearings month': '/hearings?view=month',
    'hearings week': '/hearings?view=week',
    'empty hearings week': '/hearings?view=week&date=2020-01-06',
    'hearings day': '/hearings?view=day',
    'hearings agenda': '/hearings?view=agenda',
    'hearings to update': '/hearings?tab=update',
    'hearing details': '/hearings/HRG-001',
    'hearing form': '/hearings/new?case=CASE-001',
    'edit hearing': '/hearings/HRG-006/edit',
    'hearings to print': '/hearings/print?range=week',
    deadlines: '/deadlines',
    'deadline details': '/deadlines/DL-002',
    'completed deadline': '/deadlines/DL-010',
    'deadline form': '/deadlines/new?case=CASE-001',
    'deadline rules': '/deadlines/rules',
    advocates: '/advocates',
    'advocate form': '/advocates/new',
    'edit advocate': '/advocates/ADV-005/edit',
    'advocate details': '/advocates/ADV-005',
    'advocate cases': '/advocates/ADV-002?tab=cases',
    'advocate agreements': '/advocates/ADV-002?tab=agreements',
    'advocate fees': '/advocates/ADV-002?tab=fees',
    'advocate documents': '/advocates/ADV-002?tab=documents',
  }).map(([name, path]) => [name, (page: Page, options: Parameters<typeof open>[2]) => open(page, path, options)])),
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

        await show(page, { role: 'partner', language, theme })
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

const EMPTY: Record<string, RegExp> = {
  '/clients': /No clients yet/, '/conflicts': /No checks have been run/, '/matters': /No matters yet/, '/documents': /No documents here yet/, '/tasks': /No tasks/,
  '/cases': /No cases to show/, '/hearings': /No hearings in these dates/, '/deadlines': /No deadlines to show/, '/advocates': /No advocates to show/,
  '/timesheets?tab=entries': /No time entries here/, '/billing': /No invoices here/, '/billing?tab=e-invoices': /No e-invoices here/, '/client-funds': /No money is held for clients/,
}

for (const path of Object.keys(EMPTY)) {
  for (const scenario of ['error', 'empty', 'forbidden'] as const) {
    test(`${path} has a ${scenario} state`, async ({ page }) => {
      await open(page, `${path}${path.includes('?') ? '&' : '?'}scenario=${scenario}`, { role: 'partner' })
      const text = {
        error: 'This could not be loaded',
        empty: EMPTY[path]!,
        forbidden: 'You do not have access',
      }[scenario]
      await expect(page.getByText(text).first()).toBeVisible()
      await expectAccessible(page)
    })
  }
}

test('the header fits a phone for every role', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page, '/dashboard', { role: 'consultant', language: 'ar' })
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expectNoSidewaysScroll(page)
  // A running timer takes no more room.
  await page.evaluate(async () => {
    const { data } = (await (await fetch('/api/v1/matters?status=active')).json()) as { data: { id: string }[] }
    const body = JSON.stringify({ matter_id: data[0]!.id, task_id: null, description: 'Reading the file', billable: true })
    await fetch('/api/v1/timer', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body })
  })
  await page.reload()
  await expect(page.getByTestId('timer')).toContainText('0:00')
  await expectNoSidewaysScroll(page)
})

test('a linked tab is in view on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page, '/clients/CL-1006?tab=invoices', { role: 'partner', language: 'ar' })
  await expect(page.getByRole('tab', { name: 'الفواتير' })).toBeInViewport({ ratio: 0.95 })
})
