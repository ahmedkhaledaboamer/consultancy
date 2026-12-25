import { expect, test, type Page } from '@playwright/test'
import { ask, become, open } from './helpers'

const MATTER = 'Freight charges dispute'

async function startTimer(page: Page, matter: string, description: string) {
  const form = page.getByRole('dialog', { name: 'Start timer' })
  const choice = form.getByLabel('Matter', { exact: true })
  await choice.selectOption(await choice.locator('option', { hasText: matter }).getAttribute('value'))
  await form.getByLabel('Description of the work').fill(description)
  await form.getByRole('button', { name: 'Start timer' }).click()
}

test('the timer survives a refresh, and a second one asks to stop the first', async ({ page }) => {
  await open(page, '/tasks', { role: 'partner' })
  await page.getByRole('button', { name: 'Timer, not running' }).click()
  await page.getByRole('button', { name: 'Start timer' }).click()
  await startTimer(page, MATTER, 'First piece of work')
  const timer = page.getByTestId('timer')
  await expect(timer).toContainText('0:00:0')
  await expect.poll(async () => (await timer.textContent())?.includes('0:00:00')).toBe(false)

  await page.reload()
  await expect(timer).toHaveAccessibleName(/Timer running/)
  await expect(timer).not.toContainText('0:00:00')
  await timer.click()
  await expect(page.getByText('First piece of work')).toBeVisible()

  await page.getByRole('button', { name: 'Start another timer' }).click()
  await startTimer(page, 'Bounced cheque recovery', 'Second piece of work')
  const question = page.getByRole('alertdialog', { name: 'Stop the running timer?' })
  await expect(question).toContainText(MATTER)
  // Keeping the first timer also keeps what was typed for the second.
  await question.getByRole('button', { name: 'Cancel' }).click()
  expect((await ask<{ description: { en: string } }>(page, '/timer')).description.en).toBe('First piece of work')
  await expect(page.getByLabel('Description of the work')).toHaveValue('Second piece of work')
  await page.getByRole('dialog').getByRole('button', { name: 'Start timer' }).click()
  await question.getByRole('button', { name: 'Stop it and start the new one' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  await timer.click()
  await expect(page.getByText('Second piece of work')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.goto('/timesheets?tab=entries')
  await expect(page.getByRole('row', { name: /First piece of work/ })).toContainText('Draft')
})

test('time goes from draft to submitted, approved and billed, only once', async ({ page }) => {
  await open(page, '/timesheets?tab=entries', { role: 'consultant' })
  await page.getByRole('button', { name: 'Add time' }).click()
  const form = page.getByRole('dialog', { name: 'Add time' })
  const matter = form.getByLabel('Matter', { exact: true })
  const matterId = (await matter.locator('option', { hasText: 'End-of-service claim' }).getAttribute('value'))!
  await matter.selectOption(matterId)
  await form.getByLabel('Duration').fill('1:30')
  await form.getByLabel('Description of the work').fill('Settlement memorandum')
  await form.getByRole('button', { name: 'Save' }).click()
  await expect(form).toHaveCount(0)

  const row = page.getByRole('row', { name: /Settlement memorandum/ })
  await expect(row).toContainText('Draft')
  await expect(row).toContainText('1:30')
  await row.getByRole('button', { name: /Actions for/ }).click()
  await page.getByRole('menuitem', { name: 'Submit' }).click()
  await expect(row).toContainText('Submitted')
  await expect(row.getByRole('button', { name: /Actions for/ })).toHaveCount(0)

  await become(page, 'Partner')
  await page.goto('/timesheets?tab=approvals')
  const waiting = page.getByRole('row', { name: /Settlement memorandum/ })
  if (!(await waiting.isVisible())) await page.getByRole('button', { name: 'Date' }).click()
  await waiting.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Approve 1 entry' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: /Approve/ }).click()
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  await expect(waiting).toHaveCount(0)

  await page.goto(`/billing/invoices/new?matter=${matterId}`)
  const client = page.getByLabel('Client', { exact: true })
  await client.selectOption({ label: 'James Hartley' })
  await page.getByLabel('Matter', { exact: true }).selectOption(matterId)
  await page.getByRole('button', { name: 'Add Settlement memorandum' }).click()
  await expect(page.getByText('Total including VAT')).toBeVisible()
  await page.getByRole('button', { name: 'Save draft' }).click()
  await expect(page).toHaveURL(/invoices\/INV-\d+-\d+$/)
  const number = page.url().split('/').pop()!
  await expect(page.getByRole('row', { name: /Settlement memorandum/ })).toBeVisible()

  // The draft holds the entry, so no other invoice can take it.
  await page.goto('/billing/invoices/new')
  await client.selectOption({ label: 'James Hartley' })
  await page.getByLabel('Matter', { exact: true }).selectOption(matterId)
  await expect(page.getByText(/Ready to bill|Nothing else is ready/).first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add Settlement memorandum' })).toHaveCount(0)

  await page.goto(`/billing/invoices/${number}`)
  await page.getByRole('button', { name: 'Issue invoice' }).click()
  const confirm = page.getByRole('alertdialog', { name: 'Issue this invoice?' })
  await expect(confirm).toContainText('James Hartley')
  await expect(confirm).toContainText('AED')
  await confirm.getByRole('button', { name: 'Issue invoice' }).click()
  await expect(page.getByText('This invoice is locked.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Edit' })).toHaveCount(0)
  await page.goto(`/matters/${matterId}?tab=time`)
  const billed = page.getByRole('row', { name: /Settlement memorandum/ })
  await expect(billed).toContainText('Billed')
  await expect(billed).toContainText(number)
})

test('rejected time comes back with its reason, and nobody approves their own', async ({ page }) => {
  await open(page, '/timesheets?tab=approvals', { role: 'partner' })
  await expect(page.getByText('Your own time needs another approver.').first()).toBeVisible()
  const reject = page.getByRole('row', { name: /Layla Haddad/ }).first().getByRole('button', { name: /Reject/ })
  const id = (await reject.getAttribute('aria-label'))!.replace('Reject ', '')
  await reject.click()
  const dialog = page.getByRole('dialog').or(page.getByRole('alertdialog'))
  await dialog.getByRole('textbox').fill('The matter is wrong')
  await dialog.getByRole('button', { name: 'Reject' }).click()
  await expect(dialog).toHaveCount(0)
  await become(page, 'Legal consultant')
  await page.goto('/timesheets?tab=entries&status=rejected')
  await expect(page.getByRole('row', { name: new RegExp(id) })).toContainText('The matter is wrong')
})

test('time can be added from the week grid', async ({ page }) => {
  await open(page, '/timesheets', { role: 'consultant' })
  await page.getByRole('button', { name: 'Previous week' }).click()
  await page.getByRole('button', { name: 'Next week' }).click()
  await page.getByRole('button', { name: 'Add time', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Add time' })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: /^Submit \d+ entr/ }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: /Submit/ }).click()
  await expect(page.getByText(/entr(y|ies) submitted/)).toBeVisible()
  await expect(page.getByRole('button', { name: /^Submit \d+ entr/ })).toHaveCount(0)
})
