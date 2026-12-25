import { expect, test } from '@playwright/test'
import { open } from './helpers'

test('creates a task, moves it by menu and by dragging, and works on it', async ({ page }) => {
  await open(page, '/tasks', { role: 'consultant' })
  await page.getByRole('button', { name: 'New task' }).click()
  const form = page.getByRole('dialog', { name: 'New task' })
  await form.getByLabel('Title').fill('Call the port office')
  const matter = form.getByLabel('Matter', { exact: true })
  await matter.selectOption(await matter.locator('option', { hasText: 'End-of-service claim' }).getAttribute('value'))
  await form.getByLabel('Assignee').selectOption({ label: 'Layla Haddad' })
  await form.getByRole('button', { name: 'Add item' }).click()
  await form.getByLabel('Checklist item 1').fill('Find the number')
  await form.getByRole('button', { name: 'Create task' }).click()
  await expect(form).toHaveCount(0)

  await page.getByRole('searchbox').or(page.getByPlaceholder('Search by title or number')).first().fill('port office')
  const card = page.getByRole('listitem').filter({ hasText: 'Call the port office' })
  const column = (status: string) => page.locator(`section[data-status=${status}]`)
  await expect(column('todo').getByText('Call the port office')).toBeVisible()
  await card.getByRole('button', { name: /Change the status/ }).click()
  await page.getByRole('menuitem', { name: 'In progress' }).click()
  await expect(column('in_progress').getByText('Call the port office')).toBeVisible()
  await card.dragTo(column('in_review'))
  await expect(column('in_review').getByText('Call the port office')).toBeVisible()

  await page.getByRole('link', { name: 'Call the port office' }).click()
  await page.getByRole('checkbox', { name: 'Find the number' }).click()
  await expect(page.getByRole('checkbox', { name: 'Find the number' })).toBeChecked()
  await expect(page.getByText('Checklist: 1 of 1 done')).toBeVisible()
  await page.getByLabel('Add a comment').fill('They call back tomorrow')
  await page.getByRole('button', { name: 'Add comment' }).click()
  await expect(page.getByText('They call back tomorrow')).toBeVisible()
  await expect(page.getByLabel('Add a comment')).toHaveValue('')
})

test('shows my own tasks and what is late', async ({ page }) => {
  await open(page, '/tasks', { role: 'partner' })
  await page.getByRole('button', { name: 'My tasks' }).click()
  await page.getByRole('button', { name: 'Table' }).click()
  await page.getByLabel('Due date').selectOption({ label: 'Overdue' })
  await expect(page.getByRole('row').nth(1)).toContainText('overdue')
  await expect(page.getByRole('row').filter({ hasNotText: 'Khalid Al Suhail' })).toHaveCount(1) // only the header
})
