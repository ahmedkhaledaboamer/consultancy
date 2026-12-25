import { expect, test, type Page } from '@playwright/test'
import { become, open, openMatter } from './helpers'

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')
const big = (size: number) => Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(size, 32)])

async function openUpload(page: Page) {
  await openMatter(page, 'Freight charges dispute', { role: 'partner' }, '?tab=documents')
  await page.getByRole('button', { name: 'Upload' }).click()
  return page.getByRole('dialog', { name: 'Upload documents' })
}

test('uploads a file, keeps it over a refresh, and restores an old version', async ({ page }) => {
  const dialog = await openUpload(page)
  await dialog.locator('input[type=file]').setInputFiles([
    { name: 'site-photo.png', mimeType: 'image/png', buffer: PNG },
    { name: 'program.exe', mimeType: 'application/octet-stream', buffer: PNG },
  ])
  await expect(dialog.getByText('This type of file is not accepted.')).toBeVisible()
  await expect(dialog.getByText('Ready to save')).toBeVisible()
  await dialog.getByRole('button', { name: 'Remove program.exe' }).click()
  await dialog.getByLabel('Title', { exact: true }).fill('Photo of the containers')
  await dialog.getByLabel('Category').selectOption({ label: 'Evidence' })
  await dialog.getByRole('button', { name: 'Save document' }).click()
  await expect(dialog).toHaveCount(0)
  await page.reload()
  await page.getByRole('link', { name: 'Photo of the containers' }).click()
  await expect.poll(() => page.getByRole('img', { name: /site-photo/ }).evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1)

  await page.getByRole('button', { name: 'Upload a new version' }).click()
  const version = page.getByRole('dialog', { name: 'Upload a new version' })
  await version.locator('input[type=file]').setInputFiles({ name: 'better-photo.png', mimeType: 'image/png', buffer: PNG })
  await version.getByLabel(/What changed/).fill('Sharper picture')
  await expect(version.getByText('Ready to save')).toBeVisible()
  await version.getByRole('button', { name: 'Save version' }).click()
  await expect(page.getByText('Sharper picture')).toBeVisible()
  await page.getByRole('button', { name: 'View version 1' }).click()
  await expect(page.getByText('This is an older version.')).toBeVisible()
  await page.getByRole('button', { name: 'Restore version 1' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: /Restore/ }).click()
  await expect(page.getByText(/^Version 3/)).toBeVisible()
})

test('an upload can be dropped, cancelled and tried again', async ({ page }) => {
  await openMatter(page, 'Freight charges dispute', { role: 'partner' }, '?tab=documents')
  await expect(page.getByRole('button', { name: 'Upload' })).toBeVisible()
  // The file is dropped on the list itself.
  const data = await page.evaluateHandle((size) => {
    const transfer = new DataTransfer()
    transfer.items.add(new File(['%PDF-1.4\n', new Uint8Array(size)], 'bundle.pdf', { type: 'application/pdf' }))
    return transfer
  }, 6_000_000)
  const list = page.getByText('No documents here yet.')
  await list.dispatchEvent('dragenter', { dataTransfer: data })
  await list.dispatchEvent('dragover', { dataTransfer: data })
  await list.dispatchEvent('drop', { dataTransfer: data })
  const dialog = page.getByRole('dialog', { name: 'Upload documents' })
  await expect(dialog.getByRole('progressbar', { name: 'Upload of bundle.pdf' })).toBeVisible()
  await dialog.getByRole('button', { name: 'Cancel upload of bundle.pdf' }).click()
  await expect(dialog.getByText('Cancelled')).toBeVisible()
  await dialog.getByRole('button', { name: 'Retry upload of bundle.pdf' }).click()
  await expect(dialog.getByText('Ready to save')).toBeVisible()
  await dialog.locator('input[type=file]').setInputFiles({ name: 'huge.pdf', mimeType: 'application/pdf', buffer: big(11_000_000) })
  await expect(dialog.getByText(/The file is larger than/)).toBeVisible()
})

test('asks before sharing, and keeps confidential contents from accountants', async ({ page }) => {
  await open(page, '/documents/DOC-0030', { role: 'partner' })
  await expect(page.locator('iframe')).toBeVisible()
  await page.getByRole('button', { name: 'Share with client' }).click()
  const confirm = page.getByRole('alertdialog')
  await expect(confirm).toContainText('Harbour Capital Advisory Ltd')
  await confirm.getByRole('button', { name: /Share/ }).click()
  await expect(page.getByText('Shared with client').first()).toBeVisible()

  await page.getByRole('button', { name: 'Archive' }).click()
  const archive = page.getByRole('dialog', { name: 'Archive this document?' })
  await archive.getByRole('textbox').fill('Replaced by a newer agreement')
  await archive.getByRole('button', { name: 'Archive' }).click()
  await expect(page.getByText('Archived', { exact: true }).first()).toBeVisible()

  await become(page, 'Accountant')
  await page.goto('/documents/DOC-0032')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByText('Medical report')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Download/ })).toHaveCount(0)
})

test('fills a template with the client, the matter and the date', async ({ page }) => {
  await open(page, '/documents/templates', { role: 'partner' })
  await page.getByLabel('Template').selectOption({ index: 1 })
  await page.getByLabel('Client', { exact: true }).selectOption({ label: 'Blue Dhow Logistics FZCO' })
  await page.getByLabel('Matter', { exact: true }).selectOption({ index: 1 })
  await expect(page.getByRole('main')).toContainText(/Blue Dhow Logistics FZCO/)
  await page.getByRole('button', { name: 'Create draft' }).click()
  await expect(page).toHaveURL(/documents\/DOC-\d+$/)
  await expect(page.getByText('Draft', { exact: true }).first()).toBeVisible()
})
