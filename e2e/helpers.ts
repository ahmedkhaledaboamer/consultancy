import { AxeBuilder } from '@axe-core/playwright'
import { expect, type Page } from '@playwright/test'

export type Language = 'en' | 'ar'

const USER_IDS = { admin: 'usr_001', partner: 'usr_002', consultant: 'usr_003', accountant: 'usr_004', hr: 'usr_005', client: 'usr_006' }

/** Opens a page already signed in, with the given language and theme. */
export async function open(
  page: Page,
  path: string,
  options: { role?: keyof typeof USER_IDS; language?: Language; theme?: 'light' | 'dark' } = {},
) {
  await page.addInitScript(
    ({ userId, language, theme }) => {
      // The PDF viewer is a page of the browser itself, without storage.
      if (window !== window.top) return
      if (userId && !sessionStorage.getItem('mock.session')) sessionStorage.setItem('mock.session', userId)
      if (!localStorage.getItem('erp.lang')) localStorage.setItem('erp.lang', language)
      if (!localStorage.getItem('erp.theme')) localStorage.setItem('erp.theme', theme)
    },
    { userId: options.role && USER_IDS[options.role], language: options.language ?? 'en', theme: options.theme ?? 'light' },
  )
  await page.goto(path)
}

/** Opens a matter by its English title. The references contain the year, so they are not fixed. */
export async function openMatter(page: Page, title: string, options: Parameters<typeof open>[2], suffix = '') {
  await open(page, '/login', options)
  // The mock API starts with the page, so wait for the page before asking it.
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
  const id = await page.evaluate(async (search) => {
    const response = await fetch(`/api/v1/matters?search=${encodeURIComponent(search)}`)
    const { data } = (await response.json()) as { data: { id: string }[] }
    return data[0]!.id
  }, title)
  await page.goto(`/matters/${id}${suffix}`)
  return id
}

/** Changes the demo user from the header. The data of the session stays. */
export async function become(page: Page, role: 'Partner' | 'Legal consultant' | 'Accountant' | 'HR' | 'Client' | 'Admin') {
  await page.getByRole('combobox', { name: 'Demo role' }).click()
  await page.getByRole('option', { name: role }).click()
  await expect(page.getByRole('combobox', { name: 'Demo role' })).toContainText(role)
}

/** A calendar day in Dubai, counted from today. */
export const inDays = (days: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai' }).format(new Date(Date.now() + days * 86_400_000))

/** Asks the mock API from inside the page, for numbers that depend on today's date. */
export const ask = <T>(page: Page, path: string) =>
  page.evaluate(async (url) => ((await (await fetch(url)).json()) as { data: unknown }).data, `/api/v1${path}`) as Promise<T>

export async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([])
}

export async function expectNoSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
}
