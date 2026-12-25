import { beforeEach, describe, expect, it } from 'vitest'
import { billingApi } from '@/features/billing/api'
import type { InvoiceInput, LineInput } from '@/features/billing/types'
import { dashboardApi } from '@/features/dashboard/api'
import { documentsApi, uploadsApi } from '@/features/documents/api'
import { fundsApi } from '@/features/funds/api'
import type { MovementInput } from '@/features/funds/types'
import { tasksApi } from '@/features/tasks/api'
import { timeApi } from '@/features/time/api'
import { api } from '@/lib/api-client'
import type { Role } from '@/lib/permissions'
import { db, session } from './db'
import { today } from './db/clock'

// The rules of documents, tasks, time, billing and client funds, checked through the services the screens use.

const as = (role: Role) => session.start(db.users.find((user) => user.demo && user.role === role)!.id)
const matter = (title: string) => db.matters.find((m) => m.title.en === title)!
const REASON = 'Checked against the file'
let keys = 0
const key = () => `test-${++keys}`

const line = (values: Partial<LineInput>): LineInput => ({
  kind: 'other', source_id: null, description: 'Advice', quantity: '1', unit_price: '1000.00', discount_type: 'none', discount_value: '',
  tax_category: 'standard', ...values,
})
const invoiceFor = (title: string, lines: LineInput[]): InvoiceInput => {
  const { id, client_id } = matter(title)
  return { client_id, matter_id: id, supply_date: today(), payment_terms_days: '30', payment_means: 'bank_transfer', notes: '', lines }
}
const issued = async (title: string, lines: LineInput[]) => {
  const draft = await billingApi.createInvoice(invoiceFor(title, lines), key())
  return billingApi.issue(draft.id, key())
}
const payment = (amount: string) => ({ paid_on: today(), amount, method: 'bank_transfer' as const, reference: 'FT-1' })

beforeEach(() => as('partner'))

describe('documents', () => {
  const upload = async (name: string, content: BlobPart) => {
    const file = new File([content], name)
    const { signal } = new AbortController()
    const { id } = await uploadsApi.start(file, signal)
    await uploadsApi.sendPart(id, 0, file, signal)
    return id
  }
  const details = (title: string) => {
    const { id, client_id } = matter(title)
    return {
      title: 'New file', client_id, matter_id: id, folder_id: '', category: 'other' as const, confidential: false, contract: null,
    }
  }

  it('keeps every version, and an approval covers only the version it was given for', async () => {
    const created = await documentsApi.create({ ...details('Cargo damage claim'), upload_id: await upload('one.pdf', '%PDF-1.4 one') })
    await documentsApi.changeStatus(created.id, 'in_review')
    await documentsApi.changeStatus(created.id, 'approved')
    const second = await documentsApi.addVersion(created.id, { upload_id: await upload('two.pdf', '%PDF-1.4 two'), note: 'Corrected' })
    expect(second).toMatchObject({ version: 2, status: 'draft' })
    const restored = await documentsApi.restoreVersion(created.id, 1)
    expect(restored.versions.map((v) => [v.number, v.file_name, v.restored_from])).toEqual([[3, 'one.pdf', 1], [2, 'two.pdf', null], [1, 'one.pdf', null]])
    expect(await (await documentsApi.file(created.id, 2)).text()).toBe('%PDF-1.4 two')
    expect(await (await documentsApi.file(created.id, 3)).text()).toBe('%PDF-1.4 one')
  })

  it('refuses wrong types, oversized files and disguised content', async () => {
    const { signal } = new AbortController()
    await expect(uploadsApi.start(new File(['x'], 'run.exe'), signal)).rejects.toMatchObject({ status: 422 })
    await expect(uploadsApi.start({ name: 'a.pdf', size: 11 * 1024 * 1024 } as File, signal)).rejects.toMatchObject({ status: 422 })
    await expect(upload('fake.pdf', '<html>')).rejects.toMatchObject({ status: 422 })
  })

  it('locks signed documents and archives instead of deleting', async () => {
    const signed = db.documents.find((d) => d.status === 'signed' && d.matter_id === matter('Unpaid subcontract works, Tower B').id)!
    await expect(documentsApi.addVersion(signed.id, { upload_id: 'x', note: '' })).rejects.toMatchObject({ status: 409 })
    const count = db.documents.length
    await documentsApi.archive(signed.id, REASON)
    expect(db.documents).toHaveLength(count)
    expect((await documentsApi.list({ search: signed.id })).data).toEqual([])
    expect((await documentsApi.list({ search: signed.id, show: 'archived' })).data).toHaveLength(1)
  })

  it('tells an accountant that a confidential document exists and nothing else', async () => {
    const secret = db.documents.find((d) => d.title.en === 'Engineering services contract')!
    as('accountant')
    const { data } = await documentsApi.list({ matter: secret.matter_id! })
    expect(data.find((row) => row.id === secret.id)).toMatchObject({ restricted: true })
    expect(JSON.stringify(data)).not.toContain(secret.title.en)
    await expect(documentsApi.get(secret.id)).rejects.toMatchObject({ status: 403 })
    await expect(documentsApi.file(secret.id, 1)).rejects.toMatchObject({ status: 403 })
    await expect(documentsApi.share(secret.id, true)).rejects.toMatchObject({ status: 403 })
  })

  it('fills a template and names what is missing', async () => {
    const { id, client_id } = matter('Cargo damage claim')
    const half = await documentsApi.previewTemplate('engagement-ar', { client_id, matter_id: '', date: today() })
    expect(half.fields.filter((field) => field.value === null).map((field) => field.key)).toContain('matter_title')
    const document = await documentsApi.createFromTemplate('engagement-en', { client_id, matter_id: id, date: today() })
    expect(document.status).toBe('draft')
    const file = await documentsApi.file(document.id, 1)
    expect(new TextDecoder().decode(await file.arrayBuffer())).toContain('Cargo damage claim')
  })
})

describe('confidential matters stay hidden in the new modules', () => {
  it('from a consultant outside the team', async () => {
    as('consultant')
    const hidden = db.matters.filter((m) => m.confidential && m.lawyer_id !== 'usr_003')
    const answers = JSON.stringify(await Promise.all([
      documentsApi.list({ per_page: 100 }), documentsApi.folders({}), documentsApi.folders({ client: hidden.at(-1)!.client_id }),
      tasksApi.list({ per_page: 100 }), tasksApi.board({}), timeApi.list({ per_page: 100 }), timeApi.week(''),
      api.get('/search', { params: { q: hidden.at(-1)!.title.en } }), api.get('/notifications'),
    ]))
    for (const { id, title } of hidden) {
      expect(answers).not.toContain(id)
      expect(answers).not.toContain(title.en)
    }
    await expect(documentsApi.folders({ client: hidden[0]!.client_id, matter: hidden[0]!.id })).rejects.toMatchObject({ status: 404 })
  })

  it('from an accountant in time, billing and client funds', async () => {
    as('accountant')
    const hidden = db.matters.filter((m) => m.confidential)
    const invoices = await billingApi.invoices({ per_page: 100 })
    const secret = invoices.data.filter((i) => i.matter.restricted)
    expect(secret.length).toBeGreaterThan(0)
    const answers = JSON.stringify([
      invoices, ...(await Promise.all(secret.map((i) => billingApi.invoice(i.id)))), await billingApi.expenses({ per_page: 100 }),
      await timeApi.list({ per_page: 100 }), await fundsApi.balances({ per_page: 100 }), await fundsApi.movements({ per_page: 100 }),
      await fundsApi.statement({ client: 'CL-1005' }),
    ])
    for (const { id, title } of hidden) {
      expect(answers).not.toContain(id)
      expect(answers).not.toContain(title.en)
    }
    await expect(billingApi.invoices({ matter: hidden[0]!.id })).rejects.toMatchObject({ status: 403 })
    await expect(timeApi.list({ matter: hidden[0]!.id })).rejects.toMatchObject({ status: 403 })
  })
})

describe('tasks', () => {
  it('shows a consultant only their own, and assigns only people who may see the matter', async () => {
    as('consultant')
    const { data } = await tasksApi.list({ per_page: 100 })
    const foreign = db.tasks.find((task) => !data.some((row) => row.id === task.id))!
    await expect(tasksApi.get(foreign.id)).rejects.toMatchObject({ status: 403 })
    as('partner')
    const input = { title: 'Read the minutes', description: '', matter_id: matter('Board restructuring').id, priority: 'normal' as const, due_on: '', checklist: [] }
    await expect(tasksApi.create({ ...input, assignee_id: 'usr_003' })).rejects.toMatchObject({ status: 422, errors: { assignee_id: [expect.any(String)] } })
    expect((await tasksApi.create({ ...input, assignee_id: 'usr_002' })).id).toBe('TSK-0061')
  })

  it('works out what is overdue and due today', async () => {
    const overdue = (await tasksApi.list({ due: 'overdue', per_page: 100 })).data
    expect(overdue.length).toBeGreaterThan(0)
    expect(overdue.every((task) => task.due_on! < today() && task.status !== 'done' && task.due.days_overdue > 0)).toBe(true)
    expect((await tasksApi.list({ due: 'today', per_page: 100 })).data.every((task) => task.due_on === today())).toBe(true)
  })
})

describe('time', () => {
  const work = (title: string) => ({ matter_id: matter(title).id, task_id: '', description: 'Drafting', billable: true })

  it('runs one timer for each person', async () => {
    as('consultant')
    await timeApi.startTimer(work('End-of-service claim'))
    await expect(timeApi.startTimer(work('Supplier default claim'))).rejects.toMatchObject({ status: 409 })
    expect(db.timers).toHaveLength(1)
    const count = db.timeEntries.length
    const second = await timeApi.startTimer({ ...work('Supplier default claim'), replace: true })
    expect(db.timers).toHaveLength(1)
    expect(db.timeEntries).toHaveLength(count + 1)
    expect((await timeApi.timer())?.id).toBe(second.id)
    // Somebody else's timer has nothing to do with it.
    as('partner')
    expect(await timeApi.timer()).toBeNull()
  })

  it('takes the rate from the agreement, or from the person', async () => {
    as('consultant')
    expect(await timeApi.rate(matter('End-of-service claim').id)).toEqual({ rate: '1250.00', source: 'agreement' })
    as('partner')
    expect(await timeApi.rate(matter('Cargo damage claim').id)).toEqual({ rate: '1800.00', source: 'standard' })
  })

  it('goes from draft to approved to one invoice, and is locked on the way', async () => {
    as('consultant')
    const entry = await timeApi.create({ ...work('End-of-service claim'), date: today(), duration: '1:30' })
    expect(entry).toMatchObject({ status: 'draft', hours: '1.50', amount: '1875.00' })
    await timeApi.submit([entry.id])
    await expect(timeApi.update(entry.id, { ...work('End-of-service claim'), date: today(), duration: '9' })).rejects.toMatchObject({ status: 409 })
    await expect(timeApi.approve([entry.id])).rejects.toMatchObject({ status: 403 })

    as('partner')
    const billable = async (draft = '') => (await billingApi.billable(matter('End-of-service claim').id, draft)).map((item) => item.source_id)
    expect(await billable()).not.toContain(entry.id)
    await timeApi.approve([entry.id])
    expect(await billable()).toContain(entry.id)

    const lines = [line({ kind: 'time', source_id: entry.id, quantity: '99', unit_price: '1.00' })]
    const draft = await billingApi.createInvoice(invoiceFor('End-of-service claim', lines), key())
    // The API uses its own hours and rate, whatever the request says.
    expect(draft.totals).toMatchObject({ net: '1875.00', vat: '93.75', total: '1968.75' })
    expect(await billable()).not.toContain(entry.id)
    expect(await billable(draft.id)).toContain(entry.id)
    await expect(billingApi.createInvoice(invoiceFor('End-of-service claim', lines), key())).rejects.toMatchObject({ status: 422 })
    await billingApi.issue(draft.id, key())
    await expect(billingApi.createInvoice(invoiceFor('End-of-service claim', lines), key())).rejects.toMatchObject({ status: 422 })
    expect(db.timeEntries.find((e) => e.id === entry.id)!.status).toBe('billed')
  })

  it('frees the time again when a draft is cancelled', async () => {
    const entry = db.timeEntries.find((e) => e.status === 'approved' && e.matter_id === matter('Cargo damage claim').id)!
    const lines = [line({ kind: 'time', source_id: entry.id })]
    const draft = await billingApi.createInvoice(invoiceFor('Cargo damage claim', lines), key())
    await billingApi.cancel(draft.id, REASON, key())
    expect((await billingApi.createInvoice(invoiceFor('Cargo damage claim', lines), key())).lines).toHaveLength(1)
  })

  it('returns rejected time with a reason, ready to be corrected', async () => {
    const entry = db.timeEntries.find((e) => e.status === 'submitted' && e.lawyer_id === 'usr_003')!
    await expect(timeApi.reject(entry.id, 'no')).rejects.toMatchObject({ status: 422 })
    await timeApi.reject(entry.id, REASON)
    as('consultant')
    const again = await timeApi.update(entry.id, { matter_id: entry.matter_id, task_id: '', date: today(), duration: '0:45', description: 'Clearer', billable: true })
    expect(again).toMatchObject({ status: 'draft', rejection: null, duration: '0:45' })
  })
})

describe('invoices', () => {
  it('prices discounts and VAT by line in exact fils', async () => {
    const { lines, totals } = await billingApi.preview({
      matter_id: matter('Cargo damage claim').id,
      lines: [
        line({ quantity: '3', unit_price: '333.33', discount_type: 'percent', discount_value: '10' }),
        line({ unit_price: '100.10', discount_type: 'amount', discount_value: '0.10' }),
        line({ unit_price: '500.00', tax_category: 'out_of_scope' }),
      ],
    })
    expect(lines.map((l) => [l.discount, l.net, l.vat])).toEqual([['100.00', '899.99', '45.00'], ['0.10', '100.00', '5.00'], ['0.00', '500.00', '0.00']])
    expect(totals).toMatchObject({ subtotal: '1600.09', discount: '100.10', net: '1499.99', vat: '50.00', total: '1549.99' })
  })

  it('never bills an agreed fee twice or above what is left', async () => {
    const { id } = matter('Hotel fit-out defects')
    const fixed = (await billingApi.billable(id, '')).find((item) => item.kind === 'fixed')!
    expect(fixed.max_amount).toBe('500.00')
    const bill = (unit_price: string) => billingApi.createInvoice(invoiceFor('Hotel fit-out defects', [line({ kind: 'fixed', source_id: id, unit_price })]), key())
    await expect(bill('500.01')).rejects.toMatchObject({ status: 422 })
    await bill('500.00')
    expect((await billingApi.billable(id, '')).some((item) => item.kind === 'fixed')).toBe(false)
  })

  it('leaves issuing to a partner and locks what was issued', async () => {
    as('accountant')
    const draft = await billingApi.createInvoice(invoiceFor('Cargo damage claim', [line({})]), key())
    expect(draft.can).toMatchObject({ edit: true, issue: false })
    await expect(billingApi.issue(draft.id, key())).rejects.toMatchObject({ status: 403 })
    as('partner')
    await billingApi.issue(draft.id, key())
    await expect(billingApi.updateInvoice(draft.id, invoiceFor('Cargo damage claim', [line({})]), key())).rejects.toMatchObject({ status: 409 })
    await expect(billingApi.cancel(draft.id, REASON, key())).rejects.toMatchObject({ status: 409 })
  })

  it('takes a partial payment, refuses too much and closes on the full amount', async () => {
    const invoice = await issued('Cargo damage claim', [line({})])
    const part = await billingApi.pay(invoice.id, payment('50.00'), key())
    expect(part).toMatchObject({ status: 'partially_paid', balance: '1000.00' })
    await expect(billingApi.pay(invoice.id, payment('1000.01'), key())).rejects.toMatchObject({ status: 422, errors: { amount: [expect.stringContaining('1,000.00')] } })
    expect(await billingApi.pay(invoice.id, payment('1000.00'), key())).toMatchObject({ status: 'paid', balance: '0.00' })
  })

  it('counts a repeated request once', async () => {
    const invoice = await issued('Cargo damage claim', [line({})])
    const same = key()
    const answers = await Promise.all([1, 2].map(() => billingApi.pay(invoice.id, payment('100.00'), same).catch((error: unknown) => error)))
    await billingApi.pay(invoice.id, payment('100.00'), same)
    expect(answers).toHaveLength(2)
    expect((await billingApi.invoice(invoice.id)).payments).toHaveLength(1)
  })

  it('corrects an issued invoice with a linked credit note, never above the invoice', async () => {
    const before = await dashboardApi.summary()
    const invoice = await issued('Cargo damage claim', [line({ unit_price: '999.99' })])
    const credit = (net: string) => billingApi.credit(invoice.id, { kind: 'price_changed', occurred_on: today(), reason: REASON, lines: [{ line_id: 'L1', net }] }, key())
    const note = await credit('333.33')
    expect(note).toMatchObject({ invoice_id: invoice.id, vat: '16.67', total: '350.00', invoiced_net: '999.99', correct_net: '666.66' })
    await expect(credit('666.67')).rejects.toMatchObject({ status: 422 })
    expect(await credit('666.66')).toMatchObject({ invoiced_net: '666.66', correct_net: '0.00' })
    const settled = await billingApi.invoice(invoice.id)
    expect(settled).toMatchObject({ status: 'credited', balance: '0.00', credited: settled.total, owed_to_client: null })
    expect(settled.credit_notes).toHaveLength(2)
    // Credited in full, so the firm's income is what it was.
    expect((await dashboardApi.summary()).revenue!.amount).toBe(before.revenue!.amount)
  })

  it('turns an accepted quotation into one draft invoice', async () => {
    const accepted = db.quotations.find((q) => q.status === 'accepted')!
    const invoice = await billingApi.convertQuotation(accepted.id, key())
    expect(invoice).toMatchObject({ status: 'draft', quotation_id: accepted.id })
    expect(invoice.totals.total).toBe((await billingApi.quotation(accepted.id)).total)
    await expect(billingApi.convertQuotation(accepted.id, key())).rejects.toMatchObject({ status: 409 })
  })
})

describe('client funds', () => {
  const freight = () => matter('Freight charges dispute')
  const movement = (values: Partial<MovementInput>): MovementInput => ({
    type: 'deposit', client_id: freight().client_id, matter_id: freight().id, amount: '1000.00', date: today(), reason: REASON, reference: 'R-1',
    invoice_id: '', ...values,
  })
  const balance = async () => (await fundsApi.balance(freight().client_id)).balance

  it('posts a deposit at once and keeps it out of revenue', async () => {
    const [before, revenue] = [await balance(), (await dashboardApi.summary()).revenue]
    expect(before).toBe('60000.00')
    expect(await fundsApi.request(movement({}), key())).toMatchObject({ status: 'posted', balance_after: '61000.00' })
    expect(await balance()).toBe('61000.00')
    expect((await dashboardApi.summary()).revenue).toEqual(revenue)
  })

  it('pays an invoice only after another person approves', async () => {
    const invoice = db.invoices.find((i) => i.matter_id === freight().id)!
    const { net } = invoice
    const transfer = movement({ type: 'transfer', amount: '24990.00', invoice_id: invoice.id })
    const own = await fundsApi.request(transfer, key())
    expect(own.can).toMatchObject({ approve: false, blocked: { en: expect.stringContaining('another') } })
    await expect(fundsApi.approve(own.id, key())).rejects.toMatchObject({ status: 403 })
    expect(await balance()).toBe('60000.00')

    as('admin')
    await fundsApi.approve(own.id, key())
    expect(await balance()).toBe('35010.00')
    expect(await billingApi.invoice(invoice.id)).toMatchObject({ status: 'paid', balance: '0.00', payments: [{ method: 'client_funds', amount: '24990.00' }] })
    expect(invoice.net).toBe(net)
    // The invoice is settled, so nothing more can go to it.
    await expect(fundsApi.request({ ...transfer, amount: '1.00' }, key())).rejects.toMatchObject({ status: 422 })

    const reversal = await fundsApi.reverse(own.id, REASON, key())
    await expect(fundsApi.reverse(own.id, REASON, key())).rejects.toMatchObject({ status: 409 })
    as('partner')
    await fundsApi.approve(reversal.id, key())
    expect(await balance()).toBe('60000.00')
    expect((await billingApi.invoice(invoice.id)).balance).toBe('24990.00')
  })

  it('refuses a negative balance, another client’s matter or invoice, and too large a transfer', async () => {
    const refused = async (values: Partial<MovementInput>, field: string) =>
      expect(fundsApi.request(movement(values), key())).rejects.toMatchObject({ status: 422, errors: { [field]: [expect.any(String)] } })
    await refused({ type: 'disbursement', amount: '60000.01' }, 'amount')
    await refused({ type: 'refund', matter_id: matter('Cargo damage claim').id }, 'matter_id')
    const foreign = db.invoices.find((i) => i.matter_id === matter('Physician termination').id)!
    await refused({ type: 'transfer', invoice_id: foreign.id }, 'invoice_id')
    const own = db.invoices.find((i) => i.matter_id === freight().id)!
    await refused({ type: 'transfer', invoice_id: own.id, amount: '24990.01' }, 'amount')
    await refused({ reason: '' }, 'reason')
    await refused({ reference: '' }, 'reference')
  })

  it('does not promise the same money twice', async () => {
    await fundsApi.request(movement({ type: 'refund', amount: '50000.00' }), key())
    await expect(fundsApi.request(movement({ type: 'refund', amount: '20000.00' }), key())).rejects.toMatchObject({ status: 422 })
  })

  it('prints a statement whose figures add up', async () => {
    const statement = await fundsApi.statement({ client: matter('Villa purchase and escrow terms').client_id })
    expect(statement).toMatchObject({ opening: '0.00', money_in: '150000.00', money_out: '68050.00', closing: '81950.00' })
    expect(statement.movements.at(-1)!.balance_after).toBe(statement.closing)
  })
})

describe('roles', () => {
  it('keep consultants out of billing and client funds', async () => {
    as('consultant')
    await expect(billingApi.invoices({})).rejects.toMatchObject({ status: 403 })
    await expect(fundsApi.summary()).rejects.toMatchObject({ status: 403 })
    await expect(timeApi.approve(['TIME-0001'])).rejects.toMatchObject({ status: 403 })
  })

  it('give every screen the same figures', async () => {
    const summary = await dashboardApi.summary()
    const billing = await billingApi.summary('')
    const [time, aging, overdue] = [await timeApi.list({ status: 'unbilled' }), await billingApi.aging(), await billingApi.invoices({ status: 'overdue', per_page: 100 })]
    expect(billing.unbilled_time).toBe(summary.unbilled_time!.amount)
    expect(time.meta.totals.unbilled_amount).toBe(summary.unbilled_time!.amount)
    expect(aging.total).toBe(billing.outstanding)
    expect(overdue.meta.total).toBe(summary.overdue_invoices!.count)
    expect(billing.overdue).toBe(summary.overdue_invoices!.amount)
    as('consultant')
    const own = await dashboardApi.summary()
    expect((await timeApi.list({ status: 'unbilled' })).meta.totals.unbilled_amount).toBe(own.unbilled_time!.amount)
  })
})
