import { expect, test, type Page } from '@playwright/test'
import { ask, become, inDays, open } from './helpers'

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
  await form.getByLabel('What is corrected').selectOption({ label: 'The agreed price changed' })
  await form.getByLabel('Date of the change').fill(inDays(1))
  await form.getByLabel('Reason').fill('Agreed reduction')
  await form.getByLabel('Amount to credit, line 1').fill('100')
  await expect(form).toContainText('105.00')
  await form.getByRole('button', { name: 'Review credit note' }).click()
  const confirm = page.getByRole('alertdialog', { name: 'Issue this credit note?' })
  await expect(confirm).toContainText('105.00')
  await expect(confirm).toContainText(invoice.id)
  await confirm.getByRole('button', { name: 'Issue credit note' }).click()
  await expect(form.getByLabel('Date of the change')).toHaveAccessibleDescription(/in the future/)
  await form.getByLabel('Date of the change').fill(inDays(0))
  await form.getByRole('button', { name: 'Review credit note' }).click()
  await confirm.getByRole('button', { name: 'Issue credit note' }).click()
  await expect(form).toHaveCount(0)
  await page.getByRole('link', { name: /^CRN-/ }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Tax Credit Note')
  await expect(page.getByRole('article')).toContainText(invoice.id)
  await expect(page.locator('.print-total')).toContainText('105.00')
  await expect(page.getByRole('article')).toContainText('Correct value before VAT')
})

/** Fills in one of the two dialogs about an e-invoice and saves it. */
const recordSent = async (page: Page, reference: string) => {
  await page.getByRole('button', { name: 'Record as sent' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Number at the provider').fill(reference)
  await dialog.getByRole('button', { name: 'Record as sent' }).click()
  await expect(dialog).toHaveCount(0)
}
const recordAnswer = async (page: Page, answer: 'Accepted' | 'Rejected', reason?: string) => {
  await page.getByRole('button', { name: /^(Record|Correct) the answer/ }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('radio', { name: answer }).check()
  if (reason) await dialog.getByLabel('Reason given').fill(reason)
  await dialog.getByRole('button', { name: 'Record answer' }).click()
  await expect(dialog).toHaveCount(0)
}

test('records what became of an e-invoice, without sending anything', async ({ page }) => {
  await open(page, '/billing?tab=e-invoices&kind=invoice', { role: 'accountant' })
  await expect(page.getByText('Nothing is sent from here')).toBeVisible()
  const chip = page.getByRole('group', { name: 'Show only' }).getByRole('button', { name: /^Not sent/ })
  await chip.click()
  await expect(chip).toHaveAttribute('aria-pressed', 'true')
  await expect(page).toHaveURL(/status=not_sent/)
  await page.getByRole('row').nth(1).getByRole('link').click()
  const id = page.url().split('/').at(-1)!
  await expect(page.getByRole('heading', { level: 1, name: id })).toBeVisible()
  await expect(page.getByRole('table', { name: 'What is sent' })).toContainText('Legal consultancy services')

  await page.getByRole('button', { name: 'Record as sent' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Record as sent' }).click()
  await expect(dialog.getByLabel('Number at the provider')).toHaveAccessibleDescription(/required/)
  await dialog.getByLabel('Number at the provider').fill('PRV-1')
  await dialog.getByLabel('Date sent').fill(inDays(1))
  await dialog.getByRole('button', { name: 'Record as sent' }).click()
  await expect(dialog.getByLabel('Date sent')).toHaveAccessibleDescription(/in the future/)
  await dialog.getByLabel('Date sent').fill(inDays(0))
  await dialog.getByRole('button', { name: 'Record as sent' }).click()
  await expect(page.getByText('Pending', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Record as sent' })).toHaveCount(0)

  await recordAnswer(page, 'Rejected', 'The number of the buyer is wrong')
  await expect(page.getByRole('main').getByText('The number of the buyer is wrong').first()).toBeVisible()
  await recordSent(page, 'PRV-2')
  await recordAnswer(page, 'Accepted')
  await expect(page.getByText('Accepted', { exact: true })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Sent and answered' }).getByRole('listitem')).toHaveCount(2)
  await page.getByRole('link', { name: 'Open the invoice' }).click()
  await expect(page.getByRole('link', { name: `Accepted, E-invoice ${id}` })).toBeVisible()
  await expect(page.getByText('E-invoice accepted')).toBeVisible()
})

test('a credit note waits until the e-invoice of its invoice is accepted', async ({ page }) => {
  await open(page, '/billing?tab=e-invoices&kind=credit_note&status=not_sent', { role: 'partner' })
  await page.getByRole('link', { name: /^CRN-/ }).first().click()
  const waits = page.getByText('The e-invoice of the invoice has to be accepted before this one can be sent.')
  await expect(page.getByRole('button', { name: 'Record as sent' })).toBeVisible()
  await expect(waits).toHaveCount(0)
  const corrected = page.getByRole('region', { name: 'The document' }).getByRole('link', { name: /^INV-/ })
  // The answer for the invoice was typed in by mistake, so it is taken back.
  await corrected.click()
  await recordAnswer(page, 'Rejected', 'Read the wrong line of the list')
  await page.goBack()
  await expect(waits).toBeVisible()
  await expect(page.getByRole('button', { name: 'Record as sent' })).toHaveCount(0)
  await corrected.click()
  await recordSent(page, 'PRV-3')
  await recordAnswer(page, 'Accepted')
  await page.goBack()
  await recordSent(page, 'PRV-4')
  await expect(page.getByText('Pending', { exact: true })).toBeVisible()
  // Now the credit note relies on the answer, so nobody can change it any more.
  await corrected.click()
  await expect(page.getByText('Accepted', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Correct the answer' })).toHaveCount(0)
})

test('an e-invoice waits for details that the client record does not have yet', async ({ page }) => {
  // This record is from before the city had a field of its own.
  await open(page, '/billing/invoices/new', { role: 'partner' })
  await page.getByLabel('Client', { exact: true }).selectOption({ label: 'Lumen Retail Trading LLC' })
  await page.getByLabel('Matter', { exact: true }).selectOption({ index: 1 })
  await page.getByRole('button', { name: 'Add another line' }).click()
  await page.getByLabel('Description').fill('Review of the shop agreement')
  await page.getByLabel('Unit price').fill('500')
  await page.getByRole('button', { name: 'Save draft' }).click()
  await page.getByRole('button', { name: 'Issue invoice' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Issue invoice' }).click()
  await page.getByRole('link', { name: /^Not sent, E-invoice/ }).click()
  const url = page.url()
  await expect(page.getByText('Some details are missing, so this cannot be sent yet')).toBeVisible()
  await expect(page.getByText('The client: city, emirate or state')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Record as sent' })).toHaveCount(0)
  // An accountant sees what is missing, but somebody else has to fill it in.
  await become(page, 'Accountant')
  await expect(page.getByText('Ask somebody who may change these details.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Edit the client' })).toHaveCount(0)
  await become(page, 'Partner')
  await page.getByRole('link', { name: 'Edit the client' }).click()
  await page.getByLabel('City').fill('Dubai')
  await page.getByLabel('Emirate', { exact: true }).selectOption({ label: 'Dubai' })
  await page.getByRole('button', { name: 'Save client' }).click()
  await expect(page.getByText('Client saved')).toBeVisible()
  await page.goto(url)
  await expect(page.getByText('Some details are missing, so this cannot be sent yet')).toHaveCount(0)
  await recordSent(page, 'PRV-5')
  await expect(page.getByText('Pending', { exact: true })).toBeVisible()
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
    await expect(sheet).toContainText('Apex Aora Legal Consultancy')
    await expect(sheet).toContainText('إيبكس أورا للاستشارات القانونية')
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
