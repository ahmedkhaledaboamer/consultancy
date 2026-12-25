import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { ask, open, type Language } from './helpers'

/** The strings of the application itself, so one journey runs in both languages. */
function texts(language: Language) {
  const files: Record<string, unknown> = {}
  return (name: string, values: Record<string, string | number> = {}) => {
    const [file, key] = name.split(':') as [string, string]
    files[file] ??= JSON.parse(readFileSync(`src/i18n/locales/${language}/${file}.json`, 'utf8'))
    const text = key.split('.').reduce<unknown>((part, step) => (part as Record<string, unknown> | undefined)?.[step], files[file])
    if (typeof text !== 'string') throw new Error(`There is no text "${name}"`)
    return text.replace(/\{\{(\w+)\}\}/g, (_, value: string) => String(values[value]))
  }
}

const PEOPLE = { en: { consultant: 'Layla Haddad' }, ar: { consultant: 'ليلى حداد' } }
const TYPED = {
  en: {
    client: 'Nadim Sahli', matter: 'Shop lease advice', work: 'Read the lease and wrote the advice', reason: 'Checked against the file', address: 'Example street 5', city: 'Dubai',
  },
  ar: {
    client: 'نديم السهلي', matter: 'استشارة بشأن إيجار محل', work: 'قراءة عقد الإيجار وكتابة الرأي', reason: 'بعد مراجعة الملف', address: 'شارع المثال 5', city: 'دبي',
  },
}

/** What both journeys do with the page, in the language of the journey. */
function start(page: Page, language: Language) {
  const t = texts(language)
  const errors: string[] = []
  page.on('console', (message) => {
    // The browser reports a refused request by itself. One is part of the first journey.
    if (message.type() === 'error' && !message.text().includes('422')) errors.push(message.text())
  })
  page.on('pageerror', (error) => errors.push(error.message))
  return {
    t,
    errors,
    typed: TYPED[language],
    button: (name: string, values?: Record<string, string | number>) => page.getByRole('button', { name: t(name, values), exact: true }),
    become: async (role: string) => {
      const choice = page.getByRole('combobox', { name: t('common:roles.switcher') })
      await choice.click()
      await page.getByRole('option', { name: t(`common:roles.${role}`), exact: true }).click()
      await expect(choice).toContainText(t(`common:roles.${role}`))
    },
    status: (text: string) => expect(page.getByText(text, { exact: true }).first()).toBeVisible(),
  }
}

for (const language of ['en', 'ar'] as const) {
  test(`from a new client to a paid invoice in ${language}`, async ({ page }) => {
    test.setTimeout(240_000)
    const { t, errors, typed, button, become, status } = start(page, language)

    // A consultant adds the client.
    await open(page, '/clients', { role: 'consultant', language })
    await page.getByRole('link', { name: t('clients:new'), exact: true }).click()
    await page.getByLabel(t('clients:form.nameEn')).fill(TYPED.en.client)
    await page.getByLabel(t('clients:form.nameAr')).fill(TYPED.ar.client)
    await page.getByLabel(t('clients:form.nationality')).selectOption('JO')
    await page.getByLabel(t('clients:form.idType')).selectOption('passport')
    await page.getByLabel(t('clients:form.idNumber')).fill('X0000001')
    await page.getByLabel(t('clients:form.idExpiry')).fill('2035-01-31')
    await page.getByLabel(t('clients:form.phone')).fill('+971 50 000 0000')
    await page.getByLabel(t('clients:form.email')).fill('client@client.example')
    await page.getByRole('textbox', { name: t('clients:form.address'), exact: true }).fill(typed.address)
    await page.getByLabel(t('clients:form.city'), { exact: true }).fill(typed.city)
    await page.getByLabel(t('clients:form.emirate'), { exact: true }).selectOption('dubai')
    await page.getByRole('checkbox', { name: t('clients:form.inBusiness') }).check()
    await page.getByLabel(t('clients:form.source')).selectOption('referral')
    await page.getByLabel(t('clients:list.consultant')).selectOption({ label: PEOPLE[language].consultant })
    await button('clients:form.create').click()
    await expect(page.getByRole('heading', { level: 1, name: typed.client })).toBeVisible()
    await status(t('clients:kycStatusFull.pending'))
    const client = page.url().split('/').at(-1)!

    // The matter, with its conflict check on the way.
    await page.goto(`/matters/new?client=${client}`)
    const next = () => button('common:actions.next').click()
    const step = (name: string) => expect(page.getByRole('heading', { level: 2, name: t(`matters:steps.${name}`), exact: true })).toBeVisible()
    await page.getByLabel(t('matters:wizard.searchClient')).fill(typed.client)
    await page.getByRole('radio', { name: new RegExp(typed.client) }).check()
    await next()
    await step('details')
    await page.getByRole('radio', { name: t('matters:type.advisory') }).check()
    await page.getByLabel(t(`matters:fields.${language === 'ar' ? 'title_ar' : 'title_en'}`)).fill(typed.matter)
    await page.getByLabel(t('matters:fields.practice_area')).selectOption({ index: 1 })
    await page.getByLabel(t('matters:fields.deliverable')).selectOption({ index: 1 })
    await next()
    await step('parties')
    await next()
    await step('conflict')
    await button('matters:wizard.runCheck').click()
    await page.getByRole('radio', { name: t('conflicts:decision.options.clear'), exact: true }).check()
    await page.getByLabel(t('common:form.reason')).fill(typed.reason)
    await button('conflicts:decision.save').click()
    await expect(page.getByRole('region', { name: t('conflicts:decision.title') }).getByText(typed.reason)).toBeVisible()
    await next()
    await step('team')
    await next()
    await step('fees')
    await page.getByRole('radio', { name: new RegExp(t('matters:fee.types.hourly')) }).check()
    await page.getByLabel(t('matters:fee.hourly_rate'), { exact: true }).fill('800')
    await next()
    await step('review')
    await button('matters:wizard.create').click()
    await expect(page.getByRole('heading', { level: 1, name: typed.matter })).toBeVisible()
    const matter = page.url().split('/').at(-1)!

    // Without an approved KYC the matter stays where it is.
    await button('matters:activate').click()
    await page.getByRole('dialog').getByRole('link', { name: t('matters:requirement.client_kyc') }).click()
    await expect(page).toHaveURL(new RegExp(`/clients/${client}\\?tab=kyc`))

    // The consultant completes the KYC file, and a partner approves it.
    await page.getByLabel(t('clients:list.risk')).selectOption('low')
    await page.getByLabel(t('clients:kyc.screening')).selectOption('clear')
    for (const name of ['id_document', 'proof_of_address', 'source_of_funds']) {
      await page.getByRole('checkbox', { name: t(`clients:documents.${name}`) }).check()
    }
    await button('clients:kyc.save').click()
    await expect(page.getByText(t('clients:kyc.ready'))).toBeVisible()
    await expect(button('clients:kyc.approve')).toHaveCount(0)
    await become('partner')
    await button('clients:kyc.approve').click()
    const approval = page.getByRole('dialog')
    await approval.getByLabel(t('common:form.reason')).fill(typed.reason)
    await approval.getByRole('button', { name: t('clients:kyc.approve') }).click()
    await expect(button('clients:kyc.approve')).toHaveCount(0)

    // Now it can be activated.
    await become('consultant')
    await page.goto(`/matters/${matter}`)
    await button('matters:activate').click()
    await expect(page.getByText(t('matters:statusChanged', { status: t('matters:status.active') }))).toBeVisible()

    // Time: recorded and submitted by one person, approved by another.
    await page.goto('/timesheets?tab=entries')
    await button('time:entry.add').click()
    const form = page.getByRole('dialog')
    await form.getByLabel(t('time:fields.matter'), { exact: true }).selectOption(matter)
    await form.getByLabel(t('time:fields.duration')).fill('2:30')
    await form.getByLabel(t('time:fields.description')).fill(typed.work)
    await form.getByRole('button', { name: t('time:entry.save') }).click()
    const row = page.getByRole('row').filter({ hasText: typed.work })
    await row.getByRole('button').last().click()
    await page.getByRole('menuitem', { name: t('time:entry.submit') }).click()
    await expect(row).toContainText(t('time:status.submitted'))
    await become('partner')
    await page.goto(`/timesheets?tab=approvals`)
    if (!(await row.isVisible())) await page.getByRole('columnheader', { name: t('time:fields.date') }).getByRole('button').click()
    await row.getByRole('checkbox').check()
    await button('time:approval.approve_one', { count: 1 }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: t('time:approval.approve_one', { count: 1 }) }).click()
    await expect(row).toHaveCount(0)

    // An accountant drafts the invoice, a partner issues it: 2.5 hours at 800, with 5% VAT.
    await become('accountant')
    await page.goto('/billing/invoices/new')
    await page.getByLabel(t('billing:fields.client'), { exact: true }).selectOption(client)
    await page.getByLabel(t('billing:fields.matter'), { exact: true }).selectOption(matter)
    await page.getByRole('button', { name: t('billing:lines.addOf', { description: typed.work }) }).click()
    await expect(page.getByText(/2,100\.00/).first()).toBeVisible()
    await button('billing:invoice.saveDraft').click()
    await expect(page).toHaveURL(/invoices\/INV-\d+-\d+$/)
    const invoice = page.url().split('/').at(-1)!
    await expect(page.getByText(t('billing:invoice.waiting'))).toBeVisible()
    await become('partner')
    await button('billing:invoice.issue').click()
    await page.getByRole('alertdialog').getByRole('button', { name: t('billing:invoice.issue') }).click()
    await expect(page.getByText(t('billing:invoice.locked'))).toBeVisible()

    // This client buys for a business. The accountant sends the e-invoice somewhere else and records it here.
    await become('accountant')
    await page.getByRole('link', { name: `${t('billing:eInvoice.not_sent')}, ${t('billing:fields.eInvoice')} ${invoice}` }).click()
    await expect(page.getByText(t('einvoicing:notice'), { exact: true })).toBeVisible()
    await expect(page.getByRole('main')).not.toContainText(typed.work)
    await button('einvoicing:actions.send').click()
    const paper = page.getByRole('dialog')
    await paper.getByLabel(t('einvoicing:fields.reference')).fill('TEST-E1')
    await paper.getByRole('button', { name: t('einvoicing:actions.send') }).click()
    await status(t('billing:eInvoice.pending'))
    await button('einvoicing:actions.answer').click()
    await paper.getByRole('radio', { name: t('einvoicing:answerDialog.accepted') }).check()
    await paper.getByRole('button', { name: t('einvoicing:answerDialog.save') }).click()
    await status(t('billing:eInvoice.accepted'))
    await page.getByRole('link', { name: t('einvoicing:actions.openInvoice') }).click()

    // The client pays in two parts.
    for (const [amount, reference, state] of [['100', 'TEST-1', 'partially_paid'], ['2000', 'TEST-2', 'paid']] as const) {
      await button('billing:invoice.pay').click()
      const payment = page.getByRole('dialog')
      await payment.getByLabel(t('billing:fields.amount')).fill(amount)
      await payment.getByLabel(t('billing:fields.method')).selectOption('bank_transfer')
      await payment.getByLabel(t('billing:fields.reference')).fill(reference)
      await payment.getByRole('button', { name: t('billing:payment.save') }).click()
      await expect(payment).toHaveCount(0)
      await status(t(`billing:status.${state}`))
    }
    await expect(button('billing:invoice.pay')).toHaveCount(0)
    const saved = await ask<{ status: string; total: string; balance: string }>(page, `/billing/invoices/${invoice}`)
    expect([saved.status, saved.total, saved.balance]).toEqual(['paid', '2100.00', '0.00'])

    // Everything the journey made is found from the matter, in the right direction.
    await page.goto(`/matters/${matter}?tab=billing`)
    await expect(page.getByRole('link', { name: invoice, exact: true })).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('dir', language === 'ar' ? 'rtl' : 'ltr')
    expect(errors).toEqual([])
  })

  test(`an invoice reaches the client and the books in ${language}`, async ({ page }) => {
    test.setTimeout(150_000)
    const { t, errors, typed, button, become, status } = start(page, language)
    const link = (name: string) => page.getByRole('link', { name, exact: true })
    const row = (text: string) => page.getByRole('row').filter({ hasText: text })

    // A new client has no account for the portal yet, so this one has been with the firm for a while.
    await open(page, '/portal/invoices', { role: 'client', language })
    await expect(page.getByRole('link', { name: /^INV-/ }).first()).toBeVisible()
    const matters = await ask<{ id: string; status: string }[]>(page, '/portal/matters')
    const matter = matters.find((item) => item.status === 'open')!.id

    // An accountant drafts an invoice of 1,000 and 5% VAT. The client does not see a draft.
    await become('accountant')
    await page.goto('/billing/invoices/new')
    await page.getByLabel(t('billing:fields.client'), { exact: true }).selectOption('CL-1001')
    await page.getByLabel(t('billing:fields.matter'), { exact: true }).selectOption(matter)
    await button('billing:lines.addOther').click()
    await page.getByLabel(t('billing:lines.description')).fill(typed.work)
    await page.getByLabel(t('billing:lines.price')).fill('1000')
    await expect(page.getByText(/1,050\.00/).first()).toBeVisible()
    await button('billing:invoice.saveDraft').click()
    await expect(page).toHaveURL(/invoices\/INV-\d+-\d+$/)
    const address = page.url()
    const invoice = address.split('/').at(-1)!
    await become('client')
    await page.goto('/portal/invoices')
    await expect(page.getByRole('link', { name: /^INV-/ }).first()).toBeVisible()
    await expect(link(invoice)).toHaveCount(0)

    // Once a partner has issued it, the client sees what is due.
    await become('partner')
    await page.goto(address)
    await button('billing:invoice.issue').click()
    await page.getByRole('alertdialog').getByRole('button', { name: t('billing:invoice.issue') }).click()
    await expect(page.getByText(t('billing:invoice.locked'))).toBeVisible()
    await become('client')
    await page.goto('/portal/invoices')
    await link(invoice).click()
    await expect(page.getByRole('heading', { level: 1, name: invoice })).toBeVisible()
    await status(t('portal:invoices.status.due'))
    await expect(page.getByText(t('portal:invoices.noPayments'))).toBeVisible()

    // The accountant records the payment, and both are in the books without being typed there.
    await become('accountant')
    await page.goto(address)
    await button('billing:invoice.pay').click()
    const payment = page.getByRole('dialog')
    await payment.getByLabel(t('billing:fields.amount')).fill('1050')
    await payment.getByLabel(t('billing:fields.method')).selectOption('bank_transfer')
    await payment.getByLabel(t('billing:fields.reference')).fill('TEST-3')
    await payment.getByRole('button', { name: t('billing:payment.save') }).click()
    await expect(payment).toHaveCount(0)
    await status(t('billing:status.paid'))
    const { payments } = await ask<{ payments: { id: string }[] }>(page, `/billing/invoices/${invoice}`)
    await page.goto(`/accounting?tab=journal&search=${invoice}`)
    await expect(link(`AJ-${payments[0]!.id}`)).toBeVisible()
    await link(`AJ-${invoice}`).click()
    await expect(page.getByText(t('accounting:journal.automaticNote'))).toBeVisible()
    // Fees, VAT charged, and what clients owe. The last one is settled by the payment.
    await expect(row('4100')).toContainText('1,000.00')
    await expect(row('2210')).toContainText('50.00')
    await row('1310').getByRole('link').click()
    for (const entry of [invoice, payments[0]!.id]) await expect(row(`AJ-${entry}`)).toContainText('1,050.00')
    const { checks } = await ask<{ checks: { matches: boolean }[] }>(page, '/accounting/reports/reconciliation')
    expect(checks.length).toBeGreaterThan(5)
    expect(checks.every((check) => check.matches)).toBe(true)

    // The client sees that it is paid, and prints it.
    await become('client')
    await page.goto(`/portal/invoices/${invoice}`)
    await status(t('portal:invoices.status.paid'))
    await expect(page.getByText(t('portal:invoices.howToPay'))).toHaveCount(0)
    await expect(page.getByRole('main')).toContainText('1,050.00')
    await expect(page.locator('html')).toHaveAttribute('dir', language === 'ar' ? 'rtl' : 'ltr')
    await page.getByRole('link', { name: t('portal:invoices.print') }).click()
    await expect(page.getByRole('article')).toContainText(invoice)
    await expect(page.getByRole('article')).toContainText('1,050.00')
    expect(errors).toEqual([])
  })
}
