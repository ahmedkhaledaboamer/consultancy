import { expect, test } from '@playwright/test'
import { expectAccessible, expectNoSidewaysScroll, open } from './helpers'

test('signs in with a demo account, survives a reload and signs out', async ({ page }) => {
  await open(page, '/dashboard')
  await expect(page).toHaveURL('/login')
  await page.getByRole('button', { name: 'Partner' }).click()
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByLabel('Verification code')).toBeFocused()
  await expectAccessible(page)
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

test('the picture behind the sign-in pages fits the screen', async ({ page }) => {
  for (const [width, height, file] of [[1440, 900, /login-law-\d+\.webp$/], [820, 1180, /login-law-tablet\.webp$/], [390, 664, /login-law-phone\.webp$/]] as const) {
    await page.setViewportSize({ width, height })
    await open(page, '/login')
    const picture = page.locator('picture img')
    // A missing file would be answered with index.html, which is no picture and has no width.
    await expect.poll(() => picture.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0)
    expect(await picture.evaluate((image: HTMLImageElement) => image.currentSrc)).toMatch(file)
    await expectNoSidewaysScroll(page)
    // On a phone the picture is only seen above the card, and that must not push the button off the first screen.
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeInViewport({ ratio: 1 })
    if (height > width) expect((await page.locator('main > div').boundingBox())!.y).toBeGreaterThan(150)
  }
})
