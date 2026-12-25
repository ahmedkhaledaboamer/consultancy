import { expect, test, type Page } from '@playwright/test'
import { ask, become, open } from './helpers'

const CLIENT = 'Blue Dhow Logistics FZCO'
interface Movement { id: string; reference: string; status: string }

async function request(page: Page, type: string, amount: string, reference: string, invoice?: string) {
  await page.getByRole('button', { name: 'New movement' }).click()
  const form = page.getByRole('dialog', { name: 'New movement' })
  await form.getByRole('radio', { name: type }).check()
  await form.getByLabel('Client', { exact: true }).selectOption({ label: CLIENT })
  const matter = form.getByLabel('Matter', { exact: true })
  await matter.selectOption(await matter.locator('option', { hasText: 'Freight charges dispute' }).getAttribute('value'))
  if (invoice) await form.getByRole('combobox', { name: 'Invoice' }).fill(invoice)
  await form.getByLabel('Amount').fill(amount)
  await form.getByLabel('Reference').fill(reference)
  await form.getByLabel('Reason').fill('Test of the client account')
  await form.getByRole('button', { name: 'Review' }).click()
  const confirm = page.getByRole('alertdialog')
  await expect(confirm).toContainText(CLIENT)
  await expect(confirm).toContainText('AED')
  await confirm.getByRole('button', { name: /Post deposit|Send for approval/ }).click()
  return form
}

test('a deposit is posted, and a transfer pays the invoice after another person approves it', async ({ page }) => {
  await open(page, '/client-funds?tab=movements', { role: 'accountant' })
  await expect(page.getByText(/It is not income of the firm/).first()).toBeVisible()
  await expect(await request(page, 'Deposit', '1000', 'DEP-T1')).toHaveCount(0)
  await expect(page.getByRole('row', { name: /DEP-T1/ })).toContainText('Posted')
  await expect(page.getByRole('row', { name: /DEP-T1/ })).toContainText('61,000.00')

  const { id } = (await ask<{ id: string }[]>(page, '/billing/invoices?client=CL-1002'))[0]!
  // More than the invoice needs is refused, with the reason next to the field.
  const form = await request(page, 'Transfer to invoice', '30000', 'TRF-T1', id)
  await expect(form.getByLabel('Amount')).toHaveAccessibleDescription(/balance/i)
  await form.getByLabel('Amount').fill('24990')
  await form.getByRole('button', { name: 'Review' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Send for approval' }).click()
  await expect(form).toHaveCount(0)
  await expect(page.getByRole('row', { name: /TRF-T1/ })).toContainText('Waiting for approval')
  expect((await ask<{ balance: string }>(page, `/billing/invoices/${id}`)).balance).toBe('24990.00')

  await become(page, 'Partner')
  await page.goto('/client-funds?tab=approvals')
  await page.getByRole('row', { name: /TRF-T1/ }).getByRole('button', { name: /Approve/ }).click()
  const confirm = page.getByRole('alertdialog')
  await expect(confirm).toContainText(CLIENT)
  await expect(confirm).toContainText('24,990.00')
  await confirm.getByRole('button', { name: /Approve/ }).click()
  await expect(confirm).toHaveCount(0)
  await expect(page.getByRole('row', { name: /TRF-T1/ })).toHaveCount(0)
  await page.goto(`/billing/invoices/${id}`)
  await expect(page.getByText('Paid', { exact: true }).first()).toBeVisible()
  await expect(page.getByText(/Client funds · CFM-/)).toBeVisible()
  await page.goto('/client-funds/CL-1002')
  await expect(page.getByText('AED 36,010.00').first()).toBeVisible()
})

test('more than the client has is refused and explained', async ({ page }) => {
  await open(page, '/client-funds?tab=movements', { role: 'accountant' })
  const form = await request(page, 'Refund', '60000.01', 'REF-T1')
  await expect(form.getByLabel('Amount')).toHaveAccessibleDescription(/60,000\.00/)
  await expect(form.getByLabel('Amount')).toHaveAttribute('aria-invalid', 'true')
  expect((await ask<Movement[]>(page, '/client-funds/movements?per_page=100')).some((row) => row.reference === 'REF-T1')).toBe(false)
})

test('nobody approves their own request, not even through the API', async ({ page }) => {
  await open(page, '/client-funds?tab=approvals', { role: 'partner' })
  const own = page.getByRole('row', { name: /Requested by: Khalid Al Suhail/ })
  await expect(own).toContainText('You requested this movement, so another authorised person must approve it.')
  await expect(own.getByRole('button', { name: /Approve/ })).toHaveCount(0)
  const id = (await own.textContent())!.match(/CFM-\d+/)![0]
  const answer = await page.evaluate(async (movement) => {
    const response = await fetch(`/api/v1/client-funds/movements/${movement}/approve`, { method: 'POST' })
    return [response.status, ((await response.json()) as { message: string }).message] as const
  }, id)
  expect(answer[0]).toBeGreaterThanOrEqual(403)
  expect(answer[1]).toMatch(/your own|requested/i)
  await become(page, 'Admin')
  await page.goto('/client-funds?tab=approvals')
  await page.getByRole('button', { name: new RegExp(`^Approve .*${id}`) }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Approve' }).click()
  await expect(page.getByText('Movement approved and posted.')).toBeVisible()
})

test('a posted movement is corrected with a reversal', async ({ page }) => {
  await open(page, '/client-funds/CL-1002', { role: 'partner' })
  await page.getByRole('button', { name: /^Reverse .*CFM-/ }).click()
  const dialog = page.getByRole('dialog').or(page.getByRole('alertdialog'))
  await dialog.getByRole('textbox').first().fill('Entered for the wrong client')
  await dialog.getByRole('button', { name: 'Reverse' }).click()
  await expect(page.getByRole('row', { name: /Reversal/ })).toContainText('Waiting for approval')
  await page.getByRole('link', { name: 'Statement' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Client Funds Statement')
  await expect(page.locator('.print-total')).toContainText('60,000.00')
})
