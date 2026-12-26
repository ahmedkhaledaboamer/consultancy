import { beforeEach, describe, expect, it } from 'vitest'
import { accountingApi } from '@/features/accounting/api'
import type { EntryInput, OfficeExpenseInput } from '@/features/accounting/types'
import { advocatesApi } from '@/features/advocates/api'
import { billingApi } from '@/features/billing/api'
import type { InvoiceInput } from '@/features/billing/types'
import { documentsApi, uploadsApi } from '@/features/documents/api'
import { fundsApi } from '@/features/funds/api'
import { hrApi } from '@/features/hr/api'
import type { LeaveInput } from '@/features/hr/types'
import { settingsApi } from '@/features/settings/api'
import type { FirmInput } from '@/features/settings/types'
import { api, type Paginated, type Resource } from '@/lib/api-client'
import { ROLES, type Role } from '@/lib/permissions'
import { db, session } from './db'
import { addDays, daysBetween, today } from './db/clock'
import { accountId } from './db/seed-accounting'
import { shiftMonth } from './periods'
import { rolePermissions } from './permissions'
import { reports } from './reports'

// The rules of accounting, HR and the settings, checked through the services the screens use.

const as = (role: Role) => session.start(db.users.find((user) => user.demo && user.role === role)!.id)
const REASON = 'Checked against the file'
let keys = 0
const key = () => `office-${++keys}`
const year = () => ({ from: `${today().slice(0, 4)}-01-01`, to: today() })
const ALL = { from: '2000-01-01', to: '2999-12-31' }
const status = (promise: Promise<unknown>) => promise.then(() => 200, (error: { status: number }) => error.status)

describe('accounting', () => {
  beforeEach(() => as('accountant'))
  const line = (code: string, debit: string, credit: string) => ({ account_id: accountId(code), debit, credit, note: '' })
  const entry = (values: Partial<EntryInput> = {}): EntryInput => ({
    date: today(), description: 'Bank charge', reference: 'B-1', lines: [line('5270', '50.00', ''), line('1110', '', '50.00')], ...values,
  })
  const expense = (values: Partial<Omit<OfficeExpenseInput, 'receipt'> & { receipt: string | null }> = {}) => ({
    date: today(), payee: 'Example Stationers', description: 'Paper', account_id: accountId('5230'), paid_from: accountId('1110'), reference: 'S-1', net: '100.00',
    tax_category: 'standard', receipt: null, ...values,
  })

  const checks = () => {
    const { checks: rows } = reports.reconciliation('', '')
    return rows.filter((row) => !row.matches).map((row) => `${row.key}: ${row.ledger} / ${row.module}`)
  }

  it('starts with books that match every module', () => {
    expect(checks()).toEqual([])
    const sheet = reports['balance-sheet']('', today())
    expect(sheet.balanced).toBe(true)
    expect(sheet.client_money.matches).toBe(true)
    expect(Number(sheet.client_money.total_bank)).toBeGreaterThan(0)
  })

  it('still matches after invoices, payments, credit notes, client money, costs and payroll of this session', async () => {
    const matter = db.matters.find((m) => m.title.en === 'Cargo damage claim')!
    as('partner')
    const input: InvoiceInput = {
      client_id: matter.client_id, matter_id: matter.id, supply_date: today(), payment_terms_days: '30', payment_means: 'bank_transfer', notes: '',
      lines: [
        { kind: 'other', source_id: null, description: 'Advice', quantity: '1', unit_price: '3000.33', discount_type: 'percent', discount_value: '7', tax_category: 'standard' },
        { kind: 'other', source_id: null, description: 'Abroad', quantity: '3', unit_price: '99.99', discount_type: 'none', discount_value: '', tax_category: 'zero' },
      ],
    }
    const before = Number(reports['profit-loss'](ALL.from, ALL.to).total_revenue)
    const invoice = await billingApi.issue((await billingApi.createInvoice(input, key())).id, key())
    const pay = { paid_on: today(), amount: '1000.00', method: 'cash' as const, reference: 'P-1' }
    await billingApi.pay(invoice.id, pay, key())
    await billingApi.credit(invoice.id, { kind: 'price_changed', occurred_on: today(), reason: REASON, lines: [{ line_id: invoice.lines[0]!.id, net: '333.33' }] }, key())
    expect(Number(reports['profit-loss'](ALL.from, ALL.to).total_revenue) - before).toBeCloseTo(Number(invoice.totals.net) - 333.33, 2)
    const deposit = {
      type: 'deposit' as const, client_id: matter.client_id, matter_id: matter.id, amount: '5000.00', date: today(), reason: REASON, reference: 'D-1', invoice_id: '',
    }
    const revenue = reports['profit-loss'](ALL.from, ALL.to).total_revenue
    await fundsApi.request(deposit, key())
    expect(reports['profit-loss'](ALL.from, ALL.to).total_revenue).toBe(revenue)
    as('accountant')
    const transfer = await fundsApi.request({ ...deposit, type: 'transfer', amount: '500.00', invoice_id: invoice.id }, key())
    as('partner')
    await fundsApi.approve(transfer.id, key())
    await billingApi.saveExpense(undefined, { matter_id: matter.id, date: today(), description: 'Courier', amount: '75.50', tax_category: 'standard' }, key())
    const agreement = db.agreements.find((a) => a.basis === 'fixed')
    if (agreement) await advocatesApi.addPayment(agreement.id, { amount: '1.00', paid_on: today(), method: 'bank_transfer', reference: 'A-900' }, key())
    as('accountant')
    const cost = await accountingApi.createExpense(expense({ net: '123.45' }), key())
    expect(cost).toMatchObject({ vat: '6.17', total: '129.62' })
    await accountingApi.reverseExpense(cost.id, REASON, key())
    await accountingApi.createExpense(expense({ net: '80.00', tax_category: 'exempt' }), key())
    as('hr')
    const payroll = db.payrolls.at(-1)!.id
    await hrApi.movePayroll(payroll, 'submit', undefined, key())
    as('partner')
    await hrApi.movePayroll(payroll, 'approve', undefined, key())
    expect(checks()).toEqual([])
    expect(reports['balance-sheet']('', today()).balanced).toBe(true)
    expect(reports['trial-balance'](ALL.from, ALL.to).balanced).toBe(true)
  })

  it('shows client money apart from the money of the firm', async () => {
    const sheet = await accountingApi.report('balance-sheet', year())
    const codes = [...sheet.assets, ...sheet.liabilities].map((row) => row.account.code)
    expect(codes).not.toContain('1210')
    expect(codes).not.toContain('2310')
    expect(sheet.client_money.total_owed).toBe((await fundsApi.summary()).total)
  })

  it('keeps an unbalanced entry as a draft and refuses to post it', async () => {
    const lines = [line('5270', '50.00', ''), line('1110', '', '40.00')]
    expect(await accountingApi.previewEntry(lines)).toEqual({ total_debit: '50.00', total_credit: '40.00', difference: '10.00', balanced: false })
    const draft = await accountingApi.createEntry(entry({ lines }), key())
    await expect(accountingApi.postEntry(draft.id, key())).rejects.toMatchObject({ status: 422, errors: { lines: expect.anything() as unknown } })
    await accountingApi.updateEntry(draft.id, entry(), key())
    const posted = await accountingApi.postEntry(draft.id, key())
    expect(posted).toMatchObject({ status: 'posted', can: { edit: false, reverse: true } })
    expect(await status(accountingApi.updateEntry(draft.id, entry(), key()))).toBe(409)
    expect(await status(accountingApi.removeEntry(draft.id))).toBe(409)
  })

  it('corrects a posted entry only with one linked reversal', async () => {
    const draft = await accountingApi.createEntry(entry(), key())
    await accountingApi.postEntry(draft.id, key())
    const before = (await accountingApi.accounts()).find((a) => a.code === '5270')!.balance
    const reversal = await accountingApi.reverseEntry(draft.id, { date: today(), reason: REASON }, key())
    expect(reversal).toMatchObject({ reverses: draft.id, status: 'posted' })
    expect(await accountingApi.entry(draft.id)).toMatchObject({ status: 'reversed', reversed_by: reversal.id })
    expect(Number(before) - Number((await accountingApi.accounts()).find((a) => a.code === '5270')!.balance)).toBe(50)
    expect(await status(accountingApi.reverseEntry(draft.id, { date: today(), reason: REASON }, key()))).toBe(409)
    expect(await status(accountingApi.reverseEntry(reversal.id, { date: today(), reason: REASON }, key()))).toBe(409)
  })

  it('leaves automatic entries to their documents, and control accounts to their modules', async () => {
    const [automatic] = (await accountingApi.entries({ source: 'invoice' })).data
    expect(await status(accountingApi.reverseEntry(automatic!.id, { date: today(), reason: REASON }, key()))).toBe(409)
    expect(await status(accountingApi.postEntry(automatic!.id, key()))).toBe(409)
    for (const code of ['1210', '1310', '4100', '2310']) {
      const failure = accountingApi.createEntry(entry({ lines: [line(code, '5.00', ''), line('1110', '', '5.00')] }), key())
      await expect(failure).rejects.toMatchObject({ status: 422, errors: { 'lines.0.account_id': expect.anything() as unknown } })
    }
  })

  it('refuses inactive accounts, also when they were closed after the draft', async () => {
    const inactive = entry({ lines: [line('5290', '5.00', ''), line('1110', '', '5.00')] })
    expect(await status(accountingApi.createEntry(inactive, key()))).toBe(422)
    const draft = await accountingApi.createEntry(entry(), key())
    await accountingApi.setAccountStatus(accountId('5270'), false)
    expect(await status(accountingApi.postEntry(draft.id, key()))).toBe(422)
    expect(await status(accountingApi.createExpense(expense({ account_id: accountId('5290') }), key()))).toBe(422)
  })

  it('never deletes an account with entries', async () => {
    expect(await status(accountingApi.removeAccount(accountId('5270')))).toBe(200)
    expect(await status(accountingApi.removeAccount(accountId('5200')))).toBe(409)
    expect(await status(accountingApi.setAccountStatus(accountId('1110'), false))).toBe(409)
    const created = await accountingApi.createAccount({ code: '5280', name_en: 'Cleaning', name_ar: 'التنظيف', parent_id: accountId('5000'), group: false })
    expect(created).toMatchObject({ type: 'expense', can: { remove: true } })
    const twice = accountingApi.createAccount({ code: '5280', name_en: 'Again', name_ar: 'مرة أخرى', parent_id: accountId('5000'), group: false })
    await expect(twice).rejects.toMatchObject({ status: 422, errors: { code: expect.anything() as unknown } })
  })

  it('closes months in order, and then nothing can be dated in them', async () => {
    const closed = `${db.closedThrough}-15`
    expect(await status(accountingApi.createEntry(entry({ date: closed }), key()))).toBe(422)
    expect(await status(accountingApi.createExpense(expense({ date: closed }), key()))).toBe(422)
    expect(await status(accountingApi.closePeriod(shiftMonth(db.closedThrough!, 1)))).toBe(403)
    as('partner')
    const matter = db.matters.find((m) => m.title.en === 'Cargo damage claim')!
    const money = {
      type: 'deposit' as const, client_id: matter.client_id, matter_id: matter.id, amount: '5.00', date: closed, reason: REASON, reference: 'D', invoice_id: '',
    }
    await expect(fundsApi.request(money, key())).rejects.toMatchObject({ status: 422, errors: { date: expect.anything() as unknown } })
    expect(await status(accountingApi.closePeriod(shiftMonth(db.closedThrough!, 2)))).toBe(409)
    const next = shiftMonth(db.closedThrough!, 1)
    expect((await accountingApi.closePeriod(next)).closed_through).toBe(next)
    expect(await status(accountingApi.reopenPeriod(shiftMonth(next, -1), REASON))).toBe(409)
    expect(await status(accountingApi.reopenPeriod(next, 'short'))).toBe(422)
    expect((await accountingApi.reopenPeriod(next, REASON)).closed_through).toBe(shiftMonth(next, -1))
  })

  it('refuses payments and costs of clients in a closed month', async () => {
    as('partner')
    const closed = `${db.closedThrough}-15`
    const field = (name: string) => ({ status: 422, errors: { [name]: [expect.stringContaining('closed') as unknown] } })
    const invoice = db.invoices.find((i) => i.lines.length > 0 && !i.draft && !i.cancelled && i.payments.length === 0)!
    invoice.issued_on = `${db.closedThrough}-01`
    const payment = { paid_on: closed, amount: '1.00', method: 'cash' as const, reference: 'P-9' }
    await expect(billingApi.pay(invoice.id, payment, key())).rejects.toMatchObject(field('paid_on'))
    const matter = db.matters.find((m) => m.title.en === 'Cargo damage claim')!
    const cost = { matter_id: matter.id, date: closed, description: 'Courier', amount: '75.50', tax_category: 'standard' }
    await expect(billingApi.saveExpense(undefined, cost, key())).rejects.toMatchObject(field('date'))
    const agreement = db.agreements.find((a) => a.basis === 'fixed')!
    const fee = { amount: '1.00', paid_on: closed, method: 'bank_transfer' as const, reference: 'A-901' }
    await expect(advocatesApi.addPayment(agreement.id, fee, key())).rejects.toMatchObject(field('paid_on'))
    // Nor can a cost be moved out of it.
    const { id } = await billingApi.saveExpense(undefined, { ...cost, date: today() }, key())
    db.expenses.find((e) => e.id === id)!.spent_on = closed
    await expect(billingApi.saveExpense(id, { ...cost, date: today() }, key())).rejects.toMatchObject(field('date'))
  })

  it('gives the tax categories to everybody who records office expenses', async () => {
    as('accountant')
    db.rolePermissions.accountant = rolePermissions.accountant.filter((p) => !p.startsWith('billing.'))
    expect(await status(billingApi.summary(''))).toBe(403)
    expect((await billingApi.settings()).tax_categories.map((c) => c.code)).toContain('standard')
    as('hr')
    expect(await status(billingApi.settings())).toBe(403)
  })

  it('does not close a month that has drafts or has not ended', async () => {
    as('partner')
    const month = today().slice(0, 7)
    const last = shiftMonth(month, -1)
    const draft = await accountingApi.createEntry(entry({ date: `${last}-10` }), key())
    while (db.closedThrough! < shiftMonth(last, -1)) await accountingApi.closePeriod(shiftMonth(db.closedThrough!, 1))
    expect(await status(accountingApi.closePeriod(last))).toBe(409)
    await accountingApi.removeEntry(draft.id)
    await accountingApi.closePeriod(last)
    expect(await status(accountingApi.closePeriod(month))).toBe(409)
  })

  it('does a repeated request once', async () => {
    const same = key()
    const first = await accountingApi.createExpense(expense(), same)
    expect((await accountingApi.createExpense(expense(), same)).id).toBe(first.id)
    expect(db.officeExpenses.filter((e) => e.reference === 'S-1')).toHaveLength(1)
  })

  it('keeps the receipt of an office expense', async () => {
    const { signal } = new AbortController()
    const file = new File(['%PDF-1.4 receipt'], 'receipt.pdf')
    const { id } = await uploadsApi.start(file, signal)
    await uploadsApi.sendPart(id, 0, file, signal)
    const saved = await accountingApi.createExpense(expense({ receipt: id }), key())
    expect(saved.receipt?.file_name).toBe('receipt.pdf')
    expect(await (await accountingApi.receipt(saved.id)).text()).toBe('%PDF-1.4 receipt')
  })

  it('keeps names of clients and matters out of the journal', async () => {
    const texts = (await accountingApi.entries({ source: 'client_funds', per_page: 100 })).data.map((e) => e.description.en).join(' ')
    for (const client of db.clients) expect(texts).not.toContain(client.name.en)
  })
})

describe('HR', () => {
  const employee = (name: string) => db.employees.find((e) => db.users.find((u) => u.id === e.user_id)?.name.en === name)!
  const leave = (from: number, days: number, type = 'annual'): LeaveInput => ({
    type, from: addDays(today(), from), to: addDays(today(), from + days - 1), note: '',
  })
  /** Days to the next Monday after some weeks, with all days of the leave in the same year. */
  const monday = (weeks: number, length = 5) => {
    let days = weeks * 7
    while (new Date(`${addDays(today(), days)}T00:00:00Z`).getUTCDay() !== 1) days++
    while (addDays(today(), days).slice(0, 4) !== addDays(today(), days + length - 1).slice(0, 4)) days += 7
    return days
  }

  it('shows salaries to HR and partners only', async () => {
    const { id } = employee('Layla Haddad')
    for (const role of ROLES) {
      as(role)
      const allowed = role === 'hr' || role === 'partner'
      expect(await status(hrApi.salary(id)), role).toBe(allowed ? 200 : 403)
      expect(await status(hrApi.payroll(db.payrolls[0]!.id)), role).toBe(allowed ? 200 : 403)
      expect(await status(hrApi.payslip(db.payrolls[0]!.id, id)), role).toBe(allowed ? 200 : 403)
    }
  })

  it('keeps pay, numbers and reasons for leave out of everything an administrator reads', async () => {
    as('admin')
    const answers = JSON.stringify(await Promise.all([
      hrApi.employees({ per_page: 100 }), hrApi.employee('EMP-003'), hrApi.documents({ per_page: 100 }), hrApi.leave({ per_page: 100 }), hrApi.summary(),
      api.get('/search', { params: { q: 'layla' } }), api.get('/search', { params: { q: 'PAY-' } }), api.get('/notifications'),
    ]))
    expect(answers).not.toMatch(/"(basic|housing|transport|gross|net|salary)"/)
    for (const document of db.employeeDocuments) expect(answers).not.toContain(document.number)
    expect(answers).not.toMatch(/"sick"/)
    expect(await status(hrApi.employeeLeave('EMP-003'))).toBe(403)
  })

  it('does not give the kind of leave away by the way its days are counted', async () => {
    as('consultant')
    // From a Monday to the Tuesday after the weekend: seven working days, nine calendar days.
    const { id } = await hrApi.requestLeave(leave(monday(9, 9), 9))
    const seen = async (role: Role) => {
      as(role)
      return (await hrApi.leave({ per_page: 100 })).data.find((row) => row.id === id)
    }
    expect(await seen('hr')).toMatchObject({ type: 'annual', days: 7 })
    expect(await seen('admin')).toMatchObject({ type: null, note: null, days: 9 })
    const { data } = await hrApi.leave({ per_page: 100 })
    expect(data.every((row) => row.days === daysBetween(row.from, row.to) + 1)).toBe(true)
    expect((await hrApi.leave({ type: 'annual' })).data).toEqual([])
  })

  it('masks a short number of a paper completely', async () => {
    db.employeeDocuments[0]!.number = 'AB1234'
    as('admin')
    const { data } = await hrApi.documents({ per_page: 100 })
    expect(data.find((d) => d.id === db.employeeDocuments[0]!.id)!.number).toBe('••••')
    expect((await hrApi.documents({ search: '1234' })).data).toEqual([])
    as('hr')
    expect((await hrApi.documents({ search: '1234' })).data).toHaveLength(1)
  })

  it('never puts an amount in a payroll notification', async () => {
    as('hr')
    await hrApi.movePayroll(db.payrolls.at(-1)!.id, 'submit', undefined, key())
    expect(db.notifications.at(-1)).toMatchObject({ permission: 'payroll.approve', body: { en: today().slice(0, 7) } })
  })

  it('works out which papers end soon', async () => {
    as('hr')
    const expired = await hrApi.documents({ state: 'expired' })
    expect(expired.data.every((d) => d.expiry.days_remaining < 0)).toBe(true)
    expect(expired.meta.warning_days).toBe(60)
    const { data } = await api.get<Paginated<{ id: string; title: { en: string } }>>('/notifications')
    expect(data.some((n) => n.title.en === 'Employee document expired')).toBe(true)
    as('consultant')
    const own = await api.get<Paginated<{ title: { en: string } }>>('/notifications')
    expect(own.data.some((n) => n.title.en.startsWith('Employee document'))).toBe(false)
  })

  it('lets nobody decide about their own leave', async () => {
    as('partner')
    const own = await hrApi.requestLeave(leave(monday(10), 2))
    expect(own.can).toMatchObject({ approve: false, withdraw: true, blocked: expect.anything() as unknown })
    expect(await status(hrApi.decideLeave(own.id, 'approved'))).toBe(403)
    as('hr')
    expect((await hrApi.decideLeave(own.id, 'approved')).status).toBe('approved')
    // Asking for somebody else does not get around the second person.
    const other = await hrApi.requestLeave(leave(monday(12), 1), employee('Ravi Menon').id)
    expect(await status(hrApi.decideLeave(other.id, 'approved'))).toBe(403)
    as('partner')
    expect(await status(hrApi.decideLeave(other.id, 'rejected', 'no'))).toBe(422)
    expect(await hrApi.decideLeave(other.id, 'rejected', REASON)).toMatchObject({ status: 'rejected' })
  })

  it('counts days by the rule of the type and refuses overlaps and more than is left', async () => {
    as('consultant')
    const start = monday(8)
    expect((await hrApi.previewLeave(leave(start, 5), undefined)).days).toBe(5)
    expect(await status(hrApi.previewLeave(leave(start, 5, 'sick'), undefined))).toBe(200)
    await hrApi.requestLeave(leave(start, 2))
    await expect(hrApi.requestLeave(leave(start + 1, 2))).rejects.toMatchObject({ status: 422, errors: { from: expect.anything() as unknown } })
    expect(await status(hrApi.requestLeave({ ...leave(0, 1), from: `${Number(today().slice(0, 4)) + 1}-02-01`, to: `${Number(today().slice(0, 4)) + 1}-06-01` }))).toBe(422)
    expect((await hrApi.leaveTypes()).every((type) => !type.verified)).toBe(true)
  })

  it('shows people only their own leave and payslips', async () => {
    as('consultant')
    const mine = await hrApi.myLeave()
    expect(new Set(mine.requests.map((r) => r.employee.id))).toEqual(new Set([employee('Layla Haddad').id]))
    const [slip] = await hrApi.myPayslips()
    expect((await hrApi.myPayslip(slip!.id)).employee.name.en).toBe('Layla Haddad')
    const other = db.leave.find((l) => l.employee_id === employee('Salma Farouk').id)!
    expect(await status(hrApi.withdrawLeave(other.id))).toBe(403)
  })

  it('takes payroll through two people and then locks it', async () => {
    const { id } = db.payrolls.at(-1)!
    const layla = employee('Layla Haddad').id
    const bonus = { addition: '500.00', addition_note: 'Bonus', deduction: '', deduction_note: '' }
    as('hr')
    const before = await hrApi.payroll(id)
    const adjusted = await hrApi.adjustPayroll(id, layla, bonus, key())
    expect(Number(adjusted.net) - Number(before.net)).toBe(500)
    expect(await status(hrApi.adjustPayroll(id, layla, { ...bonus, addition_note: '' }, key()))).toBe(422)
    await hrApi.movePayroll(id, 'submit', undefined, key())
    expect(await status(hrApi.adjustPayroll(id, layla, bonus, key()))).toBe(409)
    expect(await status(hrApi.movePayroll(id, 'approve', undefined, key()))).toBe(403)
    as('partner')
    expect((await hrApi.movePayroll(id, 'return', { reason: REASON }, key())).status).toBe('draft')
    as('hr')
    await hrApi.movePayroll(id, 'submit', undefined, key())
    expect(await status(hrApi.payslip(id, layla))).toBe(404)
    as('partner')
    await hrApi.movePayroll(id, 'approve', undefined, key())
    expect(await status(hrApi.movePayroll(id, 'return', { reason: REASON }, key()))).toBe(409)
    as('hr')
    expect(await status(hrApi.adjustPayroll(id, layla, bonus, key()))).toBe(409)
    expect((await hrApi.payslip(id, layla)).addition).toBe('500.00')
    const month = { basic: '1.00', housing: '', transport: '', other: '', effective_from: `${today().slice(0, 7)}-01` }
    await expect(hrApi.setSalary(layla, month)).rejects.toMatchObject({ status: 422, errors: { effective_from: expect.anything() as unknown } })
    await hrApi.movePayroll(id, 'pay', { paid_on: today(), reference: 'SAL-1' }, key())
    expect(await status(hrApi.createPayroll(today().slice(0, 7), key()))).toBe(422)
  })

  it('stops the person who prepared a payroll even when they may approve', async () => {
    const payroll = db.payrolls.at(-1)!
    payroll.prepared_by.push('usr_002')
    as('hr')
    await hrApi.movePayroll(payroll.id, 'submit', undefined, key())
    as('partner')
    expect((await hrApi.payroll(payroll.id)).can.blocked).not.toBeNull()
    expect(await status(hrApi.movePayroll(payroll.id, 'approve', undefined, key()))).toBe(403)
  })
})

describe('settings', () => {
  beforeEach(() => as('admin'))
  const user = (values = {}) => ({
    name_en: 'Nour Example', name_ar: 'نور المثال', title_en: 'Consultant', title_ar: 'مستشار', email: 'nour@apexaora.example', role: 'consultant', client_id: '', ...values,
  })
  const input = (u: Awaited<ReturnType<typeof settingsApi.inviteUser>>, values = {}) =>
    user({ name_en: u.name.en, name_ar: u.name.ar, title_en: u.title.en, title_ar: u.title.ar, email: u.email, role: u.role, client_id: u.client?.id ?? '', ...values })
  const find = async (search: string) => (await settingsApi.users({ search })).data[0]!

  it('protects one’s own account and the last administrator', async () => {
    const me = await find('Huda')
    expect(await status(settingsApi.setUserActive(me.id, false))).toBe(409)
    expect(await status(settingsApi.updateUser(me.id, input(me, { role: 'partner' })))).toBe(409)
    const second = await settingsApi.inviteUser(user({ role: 'admin' }))
    // Somebody who never signed in cannot be the only administrator left.
    session.start(second.id)
    expect(await status(settingsApi.setUserActive(me.id, false))).toBe(409)
    db.users.at(-1)!.invited_on = null
    expect((await settingsApi.setUserActive(me.id, false)).status).toBe('disabled')
    expect(await status(settingsApi.setUserActive(second.id, false))).toBe(409)
  })

  it('ends the access of a deactivated person at once', async () => {
    const layla = await find('Layla')
    await settingsApi.setUserActive(layla.id, false)
    session.start(layla.id)
    expect(await status(api.get('/auth/me'))).toBe(401)
    expect(await status(api.post('/auth/login', { email: layla.email, password: 'password' }))).toBe(422)
    as('admin')
    const { data } = await api.get<Resource<{ id: string }[]>>('/consultants')
    expect(data.some((c) => c.id === layla.id)).toBe(false)
  })

  it('checks the details of an invitation', async () => {
    await expect(settingsApi.inviteUser(user({ email: 'ADMIN@apexaora.example', role: 'client' }))).rejects.toMatchObject({
      status: 422, errors: { client_id: expect.anything() as unknown },
    })
    const invited = await settingsApi.inviteUser(user())
    expect(invited.status).toBe('invited')
    await expect(settingsApi.inviteUser(user())).rejects.toMatchObject({ status: 422, errors: { email: expect.anything() as unknown } })
    expect(await status(settingsApi.updateUser(invited.id, input(invited, { role: 'client', client_id: 'CL-1001' })))).toBe(422)
  })

  it('makes a change of permissions count with the next request', async () => {
    as('consultant')
    expect(await status(billingApi.summary(''))).toBe(403)
    as('admin')
    const matrix = await settingsApi.roles()
    const granted = matrix.groups.flatMap((g) => g.permissions).filter((p) => p.cells.find((c) => c.role === 'consultant')!.granted).map((p) => p.key)
    await settingsApi.updateRole('consultant', [...granted, 'billing.view'])
    as('consultant')
    expect(await status(billingApi.summary(''))).toBe(200)
    expect((await api.get<Resource<{ permissions: string[] }>>('/auth/me')).data.permissions).toContain('billing.view')
    as('admin')
    await settingsApi.updateRole('consultant', granted)
    expect((await settingsApi.roles()).changed_roles).toEqual([])
    as('consultant')
    expect(await status(billingApi.summary(''))).toBe(403)
  })

  it('keeps salaries, settings and the portal out of the matrix', async () => {
    const grant = async (role: Role, permission: 'hr.salaries' | 'settings.manage' | 'portal.view' | 'clients.view' | 'billing.manage') => {
      const granted = (await settingsApi.roles()).groups.flatMap((g) => g.permissions).filter((p) => p.cells.find((c) => c.role === role)!.granted).map((p) => p.key)
      return status(settingsApi.updateRole(role, [...granted, permission]))
    }
    expect(await grant('admin', 'hr.salaries')).toBe(422)
    expect(await grant('partner', 'settings.manage')).toBe(422)
    expect(await grant('client', 'clients.view')).toBe(422)
    expect(await grant('consultant', 'portal.view')).toBe(422)
    // Changing invoices needs seeing them.
    expect(await grant('consultant', 'billing.manage')).toBe(422)
    as('partner')
    expect(await status(settingsApi.roles())).toBe(403)
  })

  it('uses a new tax rate from its date and leaves issued invoices alone', async () => {
    const issued = db.invoices.find((i) => !i.draft && !i.cancelled)!
    const before = structuredClone(issued)
    expect(await status(settingsApi.addTaxRate({ category: 'standard', rate: '7.50', effective_from: today() }))).toBe(422)
    expect(await status(settingsApi.addTaxRate({ category: 'zero', rate: '7.50', effective_from: addDays(today(), 5) }))).toBe(422)
    await settingsApi.addTaxRate({ category: 'standard', rate: '7.50', effective_from: addDays(today(), 5) })
    as('partner')
    const matter = db.matters.find((m) => m.title.en === 'Cargo damage claim')!
    const lines = [{
      kind: 'other' as const, source_id: null, description: 'Advice', quantity: '1', unit_price: '1000.00', discount_type: 'none' as const, discount_value: '', tax_category: 'standard',
    }]
    const totals = async (supply_date: string) => (await billingApi.preview({ matter_id: matter.id, lines, supply_date })).totals.vat
    expect(await totals(addDays(today(), 4))).toBe('50.00')
    expect(await totals(addDays(today(), 5))).toBe('75.00')
    const invoice = { client_id: matter.client_id, matter_id: matter.id, supply_date: addDays(today(), 5), payment_terms_days: '30', payment_means: 'cheque', notes: '', lines }
    const draft = await billingApi.createInvoice(invoice, key())
    expect(draft.totals.vat).toBe('75.00')
    // The planned rate is taken back, so the draft no longer has the right one.
    as('admin')
    const planned = db.taxRates.at(-1)!
    await settingsApi.removeTaxRate(planned.id)
    as('partner')
    expect(await status(billingApi.issue(draft.id, key()))).toBe(409)
    await billingApi.updateInvoice(draft.id, invoice, key())
    expect((await billingApi.issue(draft.id, key())).totals.vat).toBe('50.00')
    expect(db.invoices.find((i) => i.id === issued.id)).toEqual(before)
    as('admin')
    expect(await status(settingsApi.removeTaxRate('TAX-001'))).toBe(409)
  })

  it('puts the firm details on new papers and keeps the notice until all are real', async () => {
    const firm = await settingsApi.firm()
    const values: FirmInput = {
      name_en: firm.name.en, name_ar: firm.name.ar, address_en: firm.address.en, address_ar: firm.address.ar, city_en: firm.city.en, city_ar: firm.city.ar,
      emirate: firm.emirate, trn: '100999999900003', licence: firm.licence,
      phone: firm.phone, email: firm.email, bank_name_en: firm.bank.name.en, bank_name_ar: firm.bank.name.ar, account_name_en: firm.bank.account_name.en,
      account_name_ar: firm.bank.account_name.ar, iban: firm.bank.iban, swift: firm.bank.swift,
    }
    await expect(settingsApi.updateFirm({ ...values, trn: '123', iban: 'AE111111111111111111111' })).rejects.toMatchObject({
      status: 422, errors: { trn: expect.anything() as unknown, iban: expect.anything() as unknown },
    })
    const partly = await settingsApi.updateFirm(values)
    expect(partly.placeholder).toBe(true)
    expect(partly.placeholders).not.toContain('trn')
    const real: FirmInput = {
      ...values, address_en: 'Office 1, Test Building', address_ar: 'مكتب 1', licence: '123456', phone: '+971 4 111 2222', email: 'office@test.invalid',
      bank_name_en: 'Test Bank', bank_name_ar: 'بنك تجريبي', iban: 'AE070331234567890123456', swift: 'TESTAEAD',
    }
    const done = await settingsApi.updateFirm(real)
    expect(done.placeholder).toBe(false)
    as('partner')
    const earlier = db.invoices.find((i) => !i.draft)!
    expect((await billingApi.invoice(earlier.id)).firm.trn).toBe(firm.trn)
    const draft = db.invoices.find((i) => i.draft && !i.cancelled)!
    const issued = await billingApi.issue(draft.id, key())
    expect(issued.firm.trn).toBe('100999999900003')
    as('admin')
    await settingsApi.updateFirm({ ...real, trn: '100999999900099' })
    as('partner')
    expect((await billingApi.invoice(draft.id)).firm.trn).toBe('100999999900003')
  })

  it('changes templates for new documents only', async () => {
    const template = await settingsApi.template('nda-en')
    const change = {
      name_en: template.name.en, name_ar: template.name.ar, description_en: template.description.en, description_ar: template.description.ar,
      category: template.category, language: template.language, title: template.title, text: 'First {{client_name}}\n\nSecond',
    }
    await expect(settingsApi.updateTemplate('nda-en', { ...change, text: 'Dear {{salary}}' })).rejects.toMatchObject({ status: 422 })
    expect((await settingsApi.updateTemplate('nda-en', change)).paragraphs).toHaveLength(2)
    await settingsApi.setTemplateActive('closing-ar', false)
    as('partner')
    const offered = await documentsApi.templates()
    expect(offered.map((t) => t.id)).not.toContain('closing-ar')
    const matter = db.matters.find((m) => m.title.en === 'Cargo damage claim')!
    const preview = await documentsApi.previewTemplate('nda-en', { client_id: matter.client_id, matter_id: matter.id, date: today() })
    expect(preview.paragraphs[0]).toMatch(/^First /)
  })
})
