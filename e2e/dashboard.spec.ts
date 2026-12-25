import { expect, test } from '@playwright/test'
import { expectAccessible, expectNoSidewaysScroll, open } from './helpers'

const viewports = { desktop: [1440, 1000], tablet: [820, 1180], mobile: [390, 844] } as const

for (const language of ['en', 'ar'] as const) {
  for (const theme of ['light', 'dark'] as const) {
    test(`is accessible and fits every screen in ${language}, ${theme}`, async ({ page }, info) => {
      const problems: string[] = []
      page.on('console', (message) => {
        if (['error', 'warning'].includes(message.type())) problems.push(message.text())
      })
      page.on('pageerror', (error) => problems.push(error.message))

      await open(page, '/dashboard', { role: 'admin', language, theme })
      await expect(page.locator('.recharts-bar-rectangle').first()).toBeVisible()
      await expect(page.getByRole('table')).toHaveCount(2)
      for (const [name, [width, height]] of Object.entries(viewports)) {
        await page.setViewportSize({ width, height })
        await expectNoSidewaysScroll(page)
        await page.screenshot({ path: info.outputPath(`${name}.png`), fullPage: true })
      }
      await page.setViewportSize({ width: 1440, height: 1000 })
      await expectAccessible(page)
      expect(problems).toEqual([])
    })
  }
}

test('switches language without losing the page', async ({ page }) => {
  await open(page, '/dashboard', { role: 'partner' })
  await page.getByRole('button', { name: 'العربية' }).click()
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await expect(page.getByRole('heading', { name: 'لوحة المعلومات' })).toBeVisible()
  const sidebar = await page.locator('aside').boundingBox()
  expect(sidebar!.x).toBeGreaterThan(640)
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
})

test('changes menus and data when the demo role changes', async ({ page }) => {
  await open(page, '/dashboard', { role: 'admin' })
  const nav = page.getByRole('navigation', { name: 'Main navigation' })
  await expect(nav.getByRole('link', { name: /Settings/ })).toBeVisible()
  await page.getByRole('combobox', { name: 'Demo role' }).click()
  await page.getByRole('option', { name: 'Legal consultant' }).click()
  await expect(page.getByText(/Your matters only/)).toBeVisible()
  await expect(nav.getByRole('link', { name: /Settings/ })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Overdue invoices' })).toHaveCount(0)
  await page.getByRole('combobox', { name: 'Demo role' }).click()
  await page.getByRole('option', { name: 'Client' }).click()
  await expect(page).toHaveURL(/portal/)
})

test('searches in Arabic and by keyboard', async ({ page }) => {
  await open(page, '/dashboard', { role: 'partner' })
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
  await page.keyboard.press('Control+k')
  await page.keyboard.type('الواحه')
  await expect(page.getByRole('option', { name: /Al Waha Medical Centre/ }).first()).toBeVisible()
  await expectAccessible(page)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL('/clients/CL-1010')
  await expect(page.getByRole('heading', { level: 1, name: 'Al Waha Medical Centre LLC' })).toBeVisible()
})

test('marks notifications as read and remembers it', async ({ page }) => {
  await open(page, '/dashboard', { role: 'partner' })
  await page.getByRole('button', { name: /^Notifications, \d+ unread$/ }).click()
  await page.getByRole('button', { name: 'Mark all as read' }).click()
  await expect(page.getByRole('button', { name: 'Notifications, none unread' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Notifications, none unread' })).toBeVisible()
})

test('opens the menu on a phone and closes it after navigation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page, '/dashboard', { role: 'admin', language: 'ar' })
  await page.getByRole('button', { name: 'فتح القائمة' }).click()
  await page.getByRole('link', { name: /الفوترة/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'الفوترة' })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('keeps sidebar items inside it, expanded and collapsed', async ({ page }) => {
  await open(page, '/dashboard', { role: 'admin' })
  const nav = page.getByRole('navigation', { name: 'Main navigation' })
  await expect(nav).toBeVisible()
  expect(await nav.evaluate((node) => node.scrollWidth - node.clientWidth)).toBe(0)
  await page.getByRole('button', { name: 'Collapse sidebar' }).click()
  await expect.poll(async () => (await page.locator('aside').boundingBox())!.width).toBe(64)
  const icon = (await nav.locator('a[aria-current=page] svg').boundingBox())!
  expect(Math.abs(icon.x + icon.width / 2 - 32)).toBeLessThan(2)
})

for (const scenario of ['error', 'empty', 'forbidden']) {
  test(`has a ${scenario} state`, async ({ page }, info) => {
    await open(page, `/dashboard?scenario=${scenario}`, { role: 'admin' })
    const text = { error: 'This could not be loaded', empty: 'No hearings are scheduled.', forbidden: 'You do not have access' }[scenario]!
    await expect(page.getByText(text).first()).toBeVisible()
    await page.screenshot({ path: info.outputPath(`${scenario}.png`), fullPage: true })
    await expectAccessible(page)
  })
}
