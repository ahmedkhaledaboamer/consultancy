import { expect, test, type Page } from '@playwright/test'
import { ask, expectAccessible, expectNoSidewaysScroll, open, openMatter } from './helpers'

const viewports = { desktop: [1440, 1000], mobile: [390, 844] } as const
const ROLES = ['admin', 'partner', 'consultant', 'accountant', 'hr', 'client'] as const
type Options = NonNullable<Parameters<typeof open>[2]>

const first = async (page: Page, path: string, options: Options) => {
  await open(page, '/billing', options)
  await expect(page.getByRole('table')).toBeVisible()
  return (await ask<{ id: string; status?: string }[]>(page, path))
}

/** Pages that screens.spec.ts does not open. */
const screens: Record<string, (page: Page, options: Options) => Promise<unknown>> = {
  'credit note': async (page, options) => page.goto(`/billing/credit-notes/${(await first(page, '/billing/credit-notes', options))[0]!.id}`),
  receipt: async (page, options) => {
    const paid = (await first(page, '/billing/invoices?per_page=100', options)).find((row) => row.status === 'paid')!
    const { payments } = await ask<{ payments: { id: string }[] }>(page, `/billing/invoices/${paid.id}`)
    await page.goto(`/billing/receipts/${payments[0]!.id}`)
  },
  'quotation details': async (page, options) => {
    const rows = await first(page, '/billing/quotations?per_page=100', options)
    await page.goto(`/billing/quotations/${rows.find((row) => row.status === 'sent')!.id}`)
  },
  'edit quotation': async (page, options) => {
    const rows = await first(page, '/billing/quotations?per_page=100', options)
    await page.goto(`/billing/quotations/${rows.find((row) => row.status === 'draft')!.id}/edit`)
  },
  'unknown address': (page, options) => open(page, '/no-such-page', options),
  'unknown record': (page, options) => open(page, '/clients/CL-9999', options),
  login: (page, options) => open(page, '/login', { language: options.language, theme: options.theme }),
}

for (const language of ['en', 'ar'] as const) {
  for (const theme of ['light', 'dark'] as const) {
    for (const [name, show] of Object.entries(screens)) {
      test(`${name} is accessible and fits in ${language}, ${theme}`, async ({ page }, info) => {
        const problems: string[] = []
        page.on('console', (message) => {
          // The browser itself reports the 404 of an unknown record and the 401 of a visitor.
          if (['error', 'warning'].includes(message.type()) && !/status of 40[14]/.test(message.text())) problems.push(message.text())
        })
        page.on('pageerror', (error) => problems.push(error.message))
        await show(page, { role: 'partner', language, theme })
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
        await expect(page.locator('html')).toHaveAttribute('dir', language === 'ar' ? 'rtl' : 'ltr')
        await expect(page.locator('[data-slot=skeleton]')).toHaveCount(0)
        for (const [size, [width, height]] of Object.entries(viewports)) {
          await page.setViewportSize({ width, height })
          await expectNoSidewaysScroll(page)
          await expectAccessible(page)
          await page.screenshot({ path: info.outputPath(`${size}.png`), fullPage: true })
        }
        expect(problems).toEqual([])
      })
    }
  }
}

/** The kind of page behind an address: every client is the same page, every tab is another one. */
const kindOf = (address: string) => {
  const { pathname, searchParams } = new URL(address, 'http://localhost')
  return pathname.replace(/\/[^/]*\d[^/]*/g, '/:id') + (searchParams.has('tab') ? `?tab=${searchParams.get('tab')}` : '')
}

for (const role of ROLES) {
  test(`every link that ${role} sees leads to a page they may open`, async ({ page }) => {
    test.setTimeout(400_000)
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await open(page, '/', { role })
    const waiting = [{ address: '/', from: 'the start' }]
    const known = new Set([kindOf('/')])
    const broken: string[] = []
    for (let next = waiting.shift(); next; next = waiting.shift()) {
      await page.goto(next.address)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await expect(page.locator('main [data-slot=skeleton]')).toHaveCount(0)
      const { text, links } = await page.evaluate(() => ({
        text: document.body.innerText, links: [...document.querySelectorAll('a[href^="/"]')].map((link) => link.getAttribute('href')!),
      }))
      const found = /Page not found|You do not have access|This could not be loaded|Something went wrong/.exec(text)
      // A text without a translation shows its key, such as "print.supplier".
      const key = /(^|\s)[a-z]\w+(\.[a-z]\w+)+(\s|$)/.exec(text)
      if (found || (key && !/\.(pdf|docx|png|jpe?g|example)\s*$/.test(key[0]))) broken.push(`${next.address} (from ${next.from}): ${found?.[0] ?? key?.[0].trim()}`)
      for (const address of links) {
        if (known.has(kindOf(address))) continue
        known.add(kindOf(address))
        waiting.push({ address, from: next.address })
      }
    }
    expect(broken).toEqual([])
    expect(errors).toEqual([])
  })
}

for (const language of ['en', 'ar'] as const) {
  test(`works with the keyboard alone in ${language}`, async ({ page }) => {
    test.setTimeout(120_000)
    const words = {
      en: { skip: 'Skip to content', menu: 'Main navigation', tasks: 'Tasks', add: 'New task' },
      ar: { skip: 'الانتقال إلى المحتوى', menu: 'القائمة الرئيسية', tasks: 'المهام', add: 'مهمة جديدة' },
    }[language]
    await open(page, '/dashboard', { role: 'partner', language })
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await page.keyboard.press('Tab')
    await expect(page.getByRole('link', { name: words.skip })).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.locator('main')).toBeFocused()
    // The tab of the browser says which section it is.
    await expect(page).toHaveTitle(/^.+ \| .+$/)

    // Every stop of the Tab key is visible and shows where the focus is.
    await page.reload()
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    for (let stop = 0; stop < 30; stop++) {
      await page.keyboard.press('Tab')
      const focus = await page.evaluate(() => {
        const element = document.activeElement!
        const style = getComputedStyle(element)
        const { width, height } = element.getBoundingClientRect()
        return {
          name: `${element.tagName} ${element.getAttribute('aria-label') ?? element.textContent.slice(0, 40)}`,
          visible: width > 0 && height > 0,
          marked: element === document.body || element.tagName === 'MAIN' || style.outlineStyle !== 'none' || style.boxShadow !== 'none',
        }
      })
      expect(focus, `stop ${stop + 1}`).toMatchObject({ visible: true, marked: true })
    }

    await page.getByRole('navigation', { name: words.menu }).getByRole('link', { name: words.tasks, exact: true }).focus()
    await page.keyboard.press('Enter')
    const add = page.getByRole('button', { name: words.add })
    await add.focus()
    await page.keyboard.press('Enter')
    const dialog = page.getByRole('dialog', { name: words.add })
    await expect(dialog).toBeVisible()
    for (let stop = 0; stop < 25; stop++) {
      await page.keyboard.press('Tab')
      expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true)
    }
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(add).toBeFocused()
  })

  test(`a session that ends leads to the login and back in ${language}`, async ({ page }) => {
    const words = {
      en: { clients: 'Clients', ended: /Your session has ended/, submit: 'Sign in', code: 'Verification code', verify: 'Verify' },
      ar: { clients: 'العملاء', ended: /انتهت جلستك/, submit: 'تسجيل الدخول', code: 'رمز التحقق', verify: 'تحقق' },
    }[language]
    await open(page, '/dashboard', { role: 'partner', language })
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    // A request of the dashboard that is still on its way would find out before the click does.
    await expect(page.locator('main [data-slot=skeleton]')).toHaveCount(0)
    await page.waitForLoadState('networkidle')
    await page.evaluate(() => sessionStorage.removeItem('mock.session'))
    await page.getByRole('link', { name: words.clients, exact: true }).click()
    await expect(page).toHaveURL('/login')
    await expect(page.getByText(words.ended)).toBeVisible()
    await expectAccessible(page)
    await page.locator('input[name=email]').fill('partner@epixaura.example')
    await page.locator('input[name=password]').fill('password')
    await page.getByRole('button', { name: words.submit, exact: true }).click()
    await page.getByLabel(words.code).fill('123456')
    await page.getByRole('button', { name: words.verify, exact: true }).click()
    await expect(page).toHaveURL('/clients')
    await expect(page.getByRole('table')).toBeVisible()
  })
}

test('a dialog opened from a menu gives the focus back to the menu button', async ({ page }) => {
  await openMatter(page, 'Kitchen staff wage complaint', { role: 'partner' })
  const button = page.getByRole('button', { name: 'Change status' })
  await button.focus()
  await page.keyboard.press('Enter')
  await page.getByRole('menuitem', { name: 'Closed' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog', { name: /^Close/ })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(button).toBeFocused()
})
