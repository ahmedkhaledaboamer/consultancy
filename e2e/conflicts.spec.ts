import { expect, test } from '@playwright/test'
import { expectAccessible, open } from './helpers'

test('finds an Arabic spelling variation, records a decision and keeps it in the history', async ({ page }) => {
  await open(page, '/conflicts', { role: 'partner', language: 'ar' })
  // The record is written إبراهيم العنبري.
  await page.getByLabel('الاسم', { exact: true }).fill('ابراهيم العنبرى')
  await page.getByRole('button', { name: 'إجراء الفحص' }).click()
  const matches = page.getByRole('region', { name: 'المطابقات' })
  await expect(matches.getByText('إبراهيم العنبري')).toBeVisible()
  await expect(matches.getByText('تطابق تام')).toBeVisible()
  await expect(matches.getByText(/خصم/)).toBeVisible()
  await expect(matches.getByRole('link')).toHaveAttribute('href', /\/matters\/MAT-/)

  await page.getByRole('radio', { name: 'يوجد تعارض' }).check()
  await page.getByRole('button', { name: 'تسجيل القرار' }).click()
  await expect(page.getByLabel('السبب')).toHaveAttribute('aria-invalid', 'true')
  await page.getByLabel('السبب').fill('الطرف خصم في ملف قائم لدى المكتب')
  await page.getByRole('button', { name: 'تسجيل القرار' }).click()
  await expect(page.getByText('الطرف خصم في ملف قائم لدى المكتب')).toBeVisible()
  await page.getByRole('link', { name: 'كل عمليات الفحص' }).click()
  const row = page.getByRole('row', { name: /ابراهيم العنبرى/ })
  await expect(row.getByText('يوجد تعارض')).toBeVisible()
})

test('hides confidential matter details from a user without access', async ({ page }) => {
  await open(page, '/conflicts', { role: 'consultant' })
  await page.getByLabel('Name', { exact: true }).fill('Pearl Dunes Resorts')
  await page.getByRole('button', { name: 'Run check' }).click()
  const matches = page.getByRole('region', { name: 'Matches' })
  await expect(matches.getByText('Details hidden: confidential matter')).toBeVisible()
  await expect(matches.getByText('Pearl Dunes Resorts LLC')).toHaveCount(0)
  await expect(matches.getByRole('link')).toHaveCount(0)
  await expect(page.getByRole('radio')).toHaveCount(1)
  await expect(page.getByRole('radio', { name: 'Needs partner review' })).toBeVisible()
  await expectAccessible(page)

  await page.getByRole('combobox', { name: 'Demo role' }).click()
  await page.getByRole('option', { name: 'Partner' }).click()
  await expect(matches.getByText('Pearl Dunes Resorts LLC')).toBeVisible()
  await expect(page.getByRole('radio', { name: 'Clear' })).toBeVisible()
})
