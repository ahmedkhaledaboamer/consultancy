import { expect, test } from '@playwright/test'
import { expectAccessible, open } from './helpers'

test('signs in with a demo account, survives a reload and signs out', async ({ page }) => {
  await open(page, '/dashboard')
  await expect(page).toHaveURL('/login')
  await page.getByRole('button', { name: 'Partner' }).click()
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.getByLabel('Verification code').fill('123456')
  await page.getByRole('button', { name: 'Verify' }).click()
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
  await page.getByRole('button', { name: /Account menu/ }).click()
  await page.getByRole('menuitem', { name: 'Sign out' }).click()
  await expect(page).toHaveURL('/login')
})

for (const language of ['en', 'ar'] as const) {
  for (const path of ['/login', '/forgot-password']) {
    test(`${path} is accessible in ${language}`, async ({ page }) => {
      await open(page, path, { language })
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await expect(page.locator('html')).toHaveAttribute('dir', language === 'ar' ? 'rtl' : 'ltr')
      await expectAccessible(page)
    })
  }
}
