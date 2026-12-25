import { expect, test, type Page } from '@playwright/test'
import { ask, open } from './helpers'

interface Row { id: string; status: string; total: string; balance: string }

/** Opens an issued invoice that nobody has paid yet. */
async function openUnpaid(page: Page) {
  await open(page, '/billing', { role: 'partner' })
  await expect(page.getByRole('table')).toBeVisible()
  const rows = await ask<Row[]>(page, '/billing/invoices?per_page=100')
  const invoice = rows.find((row) => row.status === 'issued' && row.balance === row.total)!
  await page.goto(`/billing/invoices/${invoice.id}`)
  await expect(page.getByRole('heading', { level: 1, name: invoice.id })).toBeVisible()
  return invoice
}

const pay = async (page: Page, amount: string, reference: string) => {
  const dialog = page.getByRole('dialog', { name: 'Record a payment' })
  if (!(await dialog.isVisible())) await page.getByRole('button', { name: 'Record payment' }).click()
  await dialog.getByLabel('Amount').fill(amount)
  await dialog.getByLabel('Method').selectOption({ label: 'Bank transfer' })
  await dialog.getByLabel('Reference').fill(reference)
  return dialog
}

test('takes a partial payment, refuses too much, and closes when paid in full', async ({ page }) => {
  const invoice = await openUnpaid(page)
  await (await pay(page, '1000', 'FT-1')).getByRole('button', { name: 'Record payment' }).click()
  await expect(page.getByText('Partially paid').first()).toBeVisible()
  await page.getByRole('link', { name: 'Receipt for FT-1' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Payment Receipt')
  await expect(page.locator('.print-total')).toContainText('1,000.00')
  await page.goBack()

  const dialog = await pay(page, '9999999', 'FT-2')
  await dialog.getByRole('button', { name: 'Record payment' }).click()
  await expect(dialog.getByLabel('Amount')).toHaveAccessibleDescription(/balance/i)
  const { balance } = await ask<Row>(page, `/billing/invoices/${invoice.id}`)
  await dialog.getByLabel('Amount').fill(balance)
  // A second click while the first is on its way changes nothing.
  await dialog.getByRole('button', { name: 'Record payment' }).dblclick()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByText('Paid', { exact: true }).first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Record payment' })).toHaveCount(0)
  const paid = await ask<Row & { payments: unknown[] }>(page, `/billing/invoices/${invoice.id}`)
  expect([paid.status, paid.balance, paid.payments.length]).toEqual(['paid', '0.00', 2])
})

test('corrects an issued invoice with a credit note', async ({ page }) => {
  const invoice = await openUnpaid(page)
  await expect(page.getByText('This invoice is locked.')).toBeVisible()
  await page.goto(`/billing/invoices/${invoice.id}/edit`)
  await expect(page.getByRole('button', { name: 'Save draft' })).toHaveCount(0)
  await page.goto(`/billing/invoices/${invoice.id}`)

  await page.getByRole('button', { name: 'Issue credit note' }).click()
  const form = page.getByRole('dialog', { name: 'Issue a credit note' })
  await form.getByLabel('Reason').fill('Agreed reduction')
  await form.getByLabel('Amount to credit, line 1').fill('100')
  await expect(form).toContainText('105.00')
  await form.getByRole('button', { name: 'Review credit note' }).click()
  const confirm = page.getByRole('alertdialog', { name: 'Issue this credit note?' })
  await expect(confirm).toContainText('105.00')
  await expect(confirm).toContainText(invoice.id)
  await confirm.getByRole('button', { name: 'Issue credit note' }).click()
  await expect(form).toHaveCount(0)
  await page.getByRole('link', { name: /^CRN-/ }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Tax Credit Note')
  await expect(page.getByRole('article')).toContainText(invoice.id)
  await expect(page.locator('.print-total')).toContainText('105.00')
})

test('turns an accepted quotation into a draft invoice', async ({ page }) => {
  await open(page, '/billing?tab=quotations&status=sent', { role: 'partner' })
  await page.getByRole('row').nth(1).getByRole('link').first().click()
  await page.getByRole('button', { name: 'Client accepted' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Client accepted' }).click()
  await page.getByRole('button', { name: 'Convert to invoice' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Convert to invoice' }).click()
  await expect(page).toHaveURL(/billing\/invoices\/INV-/)
  await expect(page.getByText('Draft', { exact: true }).first()).toBeVisible()
  await page.getByRole('link', { name: 'Edit' }).click()
  // The saved client and matter are chosen again.
  await expect(page.getByLabel('Client', { exact: true })).not.toHaveValue('')
  await expect(page.getByLabel('Matter', { exact: true })).not.toHaveValue('')
})

test('an accountant prepares drafts but does not issue them', async ({ page }) => {
  await open(page, '/billing?status=draft', { role: 'accountant' })
  await page.getByRole('link', { name: /^INV-/ }).first().click()
  await expect(page.getByText('This draft waits for a partner to issue it.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Issue invoice' })).toHaveCount(0)
})

for (const language of ['en', 'ar'] as const) {
  test(`prints a bilingual A4 tax invoice in ${language}`, async ({ page }, info) => {
    await open(page, '/billing', { role: 'partner', language, theme: 'dark' })
    await expect(page.getByRole('table')).toBeVisible()
    const id = (await ask<Row[]>(page, '/billing/invoices?per_page=100')).find((row) => row.status === 'overdue')!.id
    await page.goto(`/billing/invoices/${id}/print`)
    const sheet = page.getByRole('article')
    const title = page.getByRole('heading', { level: 1 })
    await expect(title).toContainText('Tax Invoice')
    await expect(title).toContainText('فاتورة ضريبية')
    await expect(sheet).toContainText('Epixaura Legal Consultancy')
    await expect(sheet).toContainText('إبيكسورا للاستشارات القانونية')
    await expect(sheet).toContainText(id)
    await expect(sheet.locator('bdi[dir=ltr]', { hasText: '100000000000003' })).toHaveCount(1)
    await page.emulateMedia({ media: 'print' })
    await expect(page.locator('html')).toHaveAttribute('dir', language === 'ar' ? 'rtl' : 'ltr')
    await expect(page.getByRole('button', { name: /Print|طباعة/ })).toBeHidden()
    await expect(sheet).toHaveCSS('background-color', 'rgb(255, 255, 255)')
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(255, 255, 255)')
    const pdf = await page.pdf({ path: info.outputPath(`invoice-${language}.pdf`), preferCSSPageSize: true, printBackground: true })
    const text = pdf.toString('latin1')
    expect(text.match(/\/Type\s*\/Page\b/g)).toHaveLength(1)
    expect(text).toMatch(/MediaBox\s*\[\s*0 0 59[45](\.\d+)? 84[12]/)
  })
}
