import { expect, test, type Page } from '@playwright/test'
import { expectAccessible, open } from './helpers'

/** A calendar day in Dubai, counted from today. */
const inDays = (days: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai' }).format(new Date(Date.now() + days * 86_400_000))
const REASON = 'Checked against the file'
const event = (page: Page, id: string) => page.locator(`.hearings-calendar a[href$="/hearings/${id}"]`)

/** The first day on which a hearing of the demo data is held, as an address of the calendar. */
async function dayOf(page: Page, id: string) {
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  return page.evaluate(async (hearing) => {
    const { data } = (await (await fetch(`/api/v1/hearings/${hearing}`)).json()) as { data: { starts_at: string } }
    return data.starts_at.slice(0, 10)
  }, id)
}

async function addHearing(page: Page, date: string, time: string) {
  await page.goto('/hearings/new?case=CASE-001')
  await page.getByLabel('Date', { exact: true }).fill(date)
  await page.getByLabel('Time (Dubai)').fill(time)
  await page.getByLabel('Hearing type').selectOption({ label: 'Exchange of memoranda' })
  await page.getByLabel('Room').fill('9')
  await page.getByRole('button', { name: 'Add hearing' }).click()
}

test('blocks filing without a licensed advocate, then files with a valid one', async ({ page }) => {
  await open(page, '/cases/CASE-010', { role: 'partner' })
  await page.getByRole('button', { name: 'File the case' }).click()
  const filing = page.getByRole('dialog', { name: 'File the case' })
  const fillIn = async () => {
    await filing.getByLabel('Case number').fill('7001')
    await filing.getByLabel('Year').fill(inDays(0).slice(0, 4))
    await filing.getByLabel('Filing date').fill(inDays(0))
    await filing.getByRole('button', { name: 'Mark as filed' }).click()
  }
  await fillIn()
  await expect(filing.getByRole('alert')).toContainText('Only a licensed advocate can plead before the courts')
  await expectAccessible(page)
  await filing.getByRole('button', { name: 'Assign advocate' }).click()

  // An advocate with an expired licence is refused, with the reason.
  const assign = page.getByRole('dialog', { name: 'Assign an advocate' })
  await assign.getByLabel('Advocate').selectOption({ label: 'Faris Al Barqawi (licence expired)' })
  await assign.getByRole('button', { name: 'Assign' }).click()
  await expect(assign.getByText(/The licence of Faris Al Barqawi expired on \d+ [A-Z][a-z]{2} \d{4}/)).toBeVisible()
  await assign.getByLabel('Advocate').selectOption({ label: 'Hind Al Sahlawi' })
  await assign.getByRole('button', { name: 'Assign' }).click()
  await expect(page.getByText('Advocate assigned').first()).toBeVisible()

  await page.getByRole('button', { name: 'File the case' }).click()
  await fillIn()
  await expect(page.getByText('Case status changed to Filed')).toBeVisible()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^\D*7001\/\d{4}\D*$/)
})

test('warns about an expired licence on an existing case', async ({ page }) => {
  await open(page, '/cases/CASE-008', { role: 'consultant' })
  await expect(page.getByText("The advocate's licence has expired")).toBeVisible()
})

test('records an adjournment, links the next hearing and turns an action into a task', async ({ page }) => {
  await open(page, '/hearings?tab=update', { role: 'partner' })
  await page.getByRole('link', { name: 'Cargo damage claim' }).click()
  await page.getByRole('button', { name: 'Record outcome' }).click()
  const dialog = page.getByRole('dialog', { name: 'Record outcome' })
  await dialog.getByRole('radio', { name: /Adjourned/ }).check()
  await dialog.getByLabel('Court decision').fill('Adjourned to hear the expert')
  await dialog.getByLabel('Next hearing date').fill(inDays(80))
  await dialog.getByLabel('Next hearing time (Dubai)').fill('12:15')
  await dialog.getByRole('button', { name: 'Add action' }).click()
  await dialog.getByLabel('Action 1', { exact: true }).fill('Call the expert')
  await dialog.getByLabel('Due date').fill(inDays(4))
  await expectAccessible(page)
  await dialog.getByRole('button', { name: 'Save outcome' }).click()

  await expect(page.getByText('Outcome recorded')).toBeVisible()
  await page.getByRole('button', { name: 'Create a task: Call the expert' }).click()
  await expect(page.getByText('Task created').first()).toBeVisible()
  await page.getByRole('link', { name: 'Open the task: Call the expert' }).click()
  await expect(page).toHaveURL(/\/tasks\/TSK-/)
  await expect(page.getByRole('heading', { name: 'Call the expert' })).toBeVisible()
  await page.goBack()
  await page.getByRole('region', { name: 'Linked hearings' }).getByRole('link').click()
  await expect(page.getByText('Continues the hearing of')).toBeVisible()
  await expect(page.getByText(/12:15–13:15/)).toBeVisible()
  await page.goto('/hearings?tab=update')
  await expect(page.getByRole('tab', { name: 'Needs update (1)' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Cargo damage claim' })).toHaveCount(0)
})

test('turns a judgment into an Unverified deadline, verifies it, and resets it after an edit', async ({ page }) => {
  await open(page, '/cases/CASE-003', { role: 'consultant' })
  await page.getByRole('button', { name: 'Record judgment' }).click()
  const form = page.getByRole('dialog', { name: 'Record judgment' })
  await form.getByLabel('Judgment date').fill(inDays(0))
  await form.getByLabel('Summary').fill('The claim was allowed in part')
  await form.getByRole('radio', { name: 'Partly won' }).check()
  await form.getByLabel('Amount awarded').fill('90000')
  await form.getByLabel('Judgment document').setInputFiles({ name: 'judgment.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 demo') })
  await form.getByRole('button', { name: 'Save judgment' }).click()

  const suggestions = page.getByRole('dialog', { name: 'Review the suggested deadlines' })
  await expect(suggestions.getByText('Demo data - must be verified by a qualified lawyer')).toBeVisible()
  await expectAccessible(page)
  await suggestions.getByRole('checkbox', { name: /File an appeal/ }).check()
  await suggestions.getByRole('button', { name: 'Add 1 deadline' }).click()
  await expect(suggestions).toHaveCount(0)

  await page.getByRole('tab', { name: 'Judgments' }).click()
  await page.getByRole('link', { name: 'judgment.pdf' }).click()
  await expect(page).toHaveURL(/\/documents\/DOC-/)
  await expect(page.getByRole('heading', { name: 'judgment', exact: true })).toBeVisible()
  await page.goBack()

  await page.getByRole('tab', { name: 'Deadlines' }).click()
  await page.getByRole('link', { name: 'File an appeal' }).click()
  await expect(page.getByText('Unverified deadline')).toBeVisible()
  await page.getByRole('button', { name: 'Verify deadline' }).click()
  await page.getByRole('button', { name: 'I have checked it' }).click()
  await expect(page.getByText(/Verified by Layla Haddad on/)).toBeVisible()
  await expect(page.getByText('Unverified deadline')).toHaveCount(0)

  await page.getByRole('button', { name: 'Change dates' }).click()
  const dates = page.getByRole('dialog', { name: 'Change the dates' })
  await dates.getByLabel('Start date').fill(inDays(3))
  const due = await dates.getByLabel('Due date').inputValue()
  await dates.getByRole('button', { name: 'Work out the due date from the rule' }).click()
  await expect(dates.getByLabel('Due date')).not.toHaveValue(due)
  await dates.getByRole('button', { name: 'Change dates' }).click()
  await expect(dates.getByLabel('Reason')).toHaveAttribute('aria-invalid', 'true')
  await dates.getByLabel('Reason').fill(REASON)
  await dates.getByRole('button', { name: 'Change dates' }).click()
  await expect(page.getByText('Unverified deadline')).toBeVisible()
  const history = page.getByRole('region', { name: 'History' })
  await expect(history.getByText('Dates changed, back to Unverified')).toBeVisible()
  await expect(history.getByText(REASON)).toBeVisible()
})

test('hides confidential hearings from people without access', async ({ page }) => {
  await open(page, '/hearings', { role: 'partner' })
  const date = await dayOf(page, 'HRG-015')
  await page.goto(`/hearings?view=month&date=${date}`)
  await expect(event(page, 'HRG-015')).toContainText('Physician termination')

  await page.getByRole('combobox', { name: 'Demo role' }).click()
  await page.getByRole('option', { name: 'Legal consultant' }).click()
  await expect(event(page, 'HRG-015')).toHaveCount(0)
  await page.goto(`/hearings?view=month&date=${date}`)
  await expect(page.locator('.hearings-calendar')).toBeVisible()
  await expect(event(page, 'HRG-015')).toHaveCount(0)
  await page.goto('/hearings/HRG-015')
  await expect(page.getByRole('heading', { name: 'You do not have access' })).toBeVisible()
  await page.keyboard.press('Control+k')
  await page.keyboard.type('Physician termination')
  await expect(page.getByText(/Nothing matches/).first()).toBeVisible()
})

test('asks before saving a hearing at a busy time', async ({ page }) => {
  await open(page, '/hearings', { role: 'partner' })
  await addHearing(page, await dayOf(page, 'HRG-005'), '10:30')
  const clash = page.getByRole('alertdialog').or(page.getByRole('dialog', { name: 'Someone is already busy then' })).first()
  await expect(clash).toContainText(/Saeed Al Mazrui has a hearing at \W*10:00/)
  await clash.getByRole('button', { name: 'Change the time' }).click()
  await expect(page).toHaveURL(/hearings\/new/)
  await page.getByRole('button', { name: 'Add hearing' }).click()
  await clash.getByRole('button', { name: 'Save anyway' }).click()
  await expect(page).toHaveURL(/hearings\/HRG-\d+$/)
})

// Far behind Dubai, far ahead of it, and a half-hour zone with daylight saving.
for (const timezoneId of ['Pacific/Pago_Pago', 'Pacific/Kiritimati', 'Australia/Adelaide']) {
  test.describe(`with the browser in ${timezoneId}`, () => {
    test.use({ timezoneId })

    test('hearing times stay on the clock of Dubai', async ({ page }) => {
      const [late, early] = [inDays(70), inDays(71)]
      await open(page, '/hearings', { role: 'partner' })
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      const ids: string[] = []
      for (const [date, time] of [[late, '23:15'], [early, '00:30']] as const) {
        await addHearing(page, date, time)
        await expect(page).toHaveURL(/hearings\/HRG-\d+$/)
        ids.push(page.url().split('/').at(-1)!)
        await expect(page.getByText(new RegExp(`${time}–`)).first()).toBeVisible()
      }
      for (const [i, date, time] of [[0, late, '23:15'], [1, early, '00:30']] as const) {
        await page.goto(`/hearings?view=month&date=${date}`)
        await expect(event(page, ids[i]!)).toContainText(time)
        // The calendar places events over the days, so the position tells the day.
        const [box, cell] = [await event(page, ids[i]!).boundingBox(), await page.locator(`[data-date="${date}"]`).first().boundingBox()]
        expect(box!.x).toBeGreaterThanOrEqual(cell!.x)
        expect(box!.x + box!.width).toBeLessThanOrEqual(cell!.x + cell!.width + 1)
        expect(box!.y).toBeGreaterThanOrEqual(cell!.y)
        expect(box!.y + box!.height).toBeLessThanOrEqual(cell!.y + cell!.height + 1)
        await page.goto(`/hearings?view=day&date=${date}`)
        await expect(event(page, ids[i]!)).toContainText(time)
        await page.goto(`/hearings/${ids[i]}/edit`)
        await expect(page.getByLabel('Date', { exact: true })).toHaveValue(date)
        await expect(page.getByLabel('Time (Dubai)')).toHaveValue(time)
      }
    })
  })
}

for (const language of ['en', 'ar'] as const) {
  test(`the calendar works in ${language}, from the keyboard too`, async ({ page }) => {
    const text = {
      en: { month: 'Month', week: 'Week', day: 'Day', agenda: 'Agenda', next: 'Next', first: /Mon/, last: /Sun/ },
      ar: { month: 'شهر', week: 'أسبوع', day: 'يوم', agenda: 'جدول', next: 'التالي', first: /الاثنين/, last: /الأحد/ },
    }[language]
    await open(page, '/hearings', { role: 'partner', language })
    const date = await dayOf(page, 'HRG-005')
    await page.goto(`/hearings?date=${date}`)
    const views = page.getByRole('group', { name: language === 'en' ? 'Calendar view' : /التقويم/ })
    await expect(views.getByRole('button', { name: text.month, exact: true })).toHaveAttribute('aria-pressed', 'true')

    const [first, last] = await Promise.all([text.first, text.last].map(async (name) =>
      (await page.locator('.hearings-calendar').getByText(name).first().boundingBox())!.x))
    if (language === 'ar') expect(first).toBeGreaterThan(last!)
    else expect(first).toBeLessThan(last!)

    for (const view of ['week', 'day'] as const) {
      await views.getByRole('button', { name: text[view], exact: true }).click()
      await expect(event(page, 'HRG-005')).toContainText('10:00')
      await expect(event(page, 'HRG-005').locator('bdi')).toHaveAttribute('dir', 'ltr')
    }
    await page.getByRole('button', { name: text.next, exact: true }).click()
    await expect(event(page, 'HRG-005')).toHaveCount(0)
    await page.goBack()
    await page.goto(`/hearings?view=week&date=${date}`)
    await event(page, 'HRG-005').focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/hearings\/HRG-005$/)
  })
}

test('opens on the agenda on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page, '/hearings', { role: 'partner', language: 'ar' })
  await expect(page.getByRole('button', { name: 'جدول', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.hearings-calendar')).toHaveCount(0)
})

test('prints the hearings of a week without the application around them', async ({ page }) => {
  await open(page, '/hearings', { role: 'partner' })
  const date = await dayOf(page, 'HRG-005')
  await page.goto(`/hearings/print?range=week&date=${date}`)
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByRole('heading', { name: 'Hearings of the week' })).toBeVisible()
  await expect(page.getByRole('cell', { name: '10:00–11:00' })).toBeVisible()
  await expect(page.getByRole('navigation')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Print' })).toBeHidden()
})

test('an accountant pays an advocate, but never more than is owed', async ({ page }) => {
  await open(page, '/advocates/ADV-005', { role: 'accountant' })
  await expect(page.getByRole('tab')).toHaveText(['Fees and payments'])
  await page.getByRole('button', { name: 'Record payment' }).click()
  const dialog = page.getByRole('dialog', { name: /Record a payment to Faris Al Barqawi/ })
  await dialog.getByLabel('Amount').fill('11000.01')
  await dialog.getByLabel('Payment date').fill(inDays(0))
  await dialog.getByLabel('Payment method').selectOption({ label: 'Cheque' })
  await dialog.getByLabel('Reference').fill('CHQ-1')
  await dialog.getByRole('button', { name: 'Record payment' }).click()
  await expect(dialog.getByLabel('Amount')).toHaveAttribute('aria-invalid', 'true')
  await dialog.getByLabel('Amount').fill('11000')
  await dialog.getByRole('button', { name: 'Record payment' }).click()
  await expect(page.getByText('Payment recorded')).toBeVisible()
  await expect(page.getByText('AED 0.00').first()).toBeVisible()
})
