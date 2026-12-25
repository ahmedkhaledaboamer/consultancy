import { beforeEach, describe, expect, it } from 'vitest'
import { accountingApi } from '@/features/accounting/api'
import { billingApi } from '@/features/billing/api'
import type { InvoiceInput, LineInput } from '@/features/billing/types'
import { clientsApi } from '@/features/clients/api'
import { clientDefaults, clientSchema, type ClientFormValues } from '@/features/clients/schemas'
import type { ClientInput } from '@/features/clients/types'
import { eInvoicingApi } from '@/features/einvoicing/api'
import { E_INVOICE_FILTERS } from '@/features/einvoicing/types'
import { notificationsApi } from '@/features/notifications/api'
import { settingsApi } from '@/features/settings/api'
import type { Role } from '@/lib/permissions'
import { db, session } from './db'
import { addDays, today } from './db/clock'
import { accountId } from './db/seed-accounting'
import { reports } from './reports'

// What has to be sent as an e-invoice, what people record about it, and invoices that come in. Nothing here is
// connected to a provider or to the tax authority.

const as = (role: Role) => session.start(db.users.find((user) => user.demo && user.role === role)!.id)
const status = (promise: Promise<unknown>) => promise.then(() => 200, (error: { status: number }) => error.status)
const REASON = 'The address is not complete'
let keys = 0
const key = () => `e-invoice-${++keys}`

const COMPANY = 'CL-1003'
const PRIVATE_PERSON = 'CL-1012'
/** Its record is from before the city had a field of its own. */
const OLD_RECORD = 'CL-1013'

const line = (values: Partial<LineInput> = {}): LineInput => ({
  kind: 'other', source_id: null, description: 'Advice', quantity: '1', unit_price: '1000.00', discount_type: 'none', discount_value: '',
  tax_category: 'standard', ...values,
})
const matterOf = (client: string) => db.matters.find((m) => m.client_id === client && m.status !== 'closed' && !m.confidential) ?? db.matters.find((m) => m.client_id === client)!
const draftFor = (client: string, values: Partial<InvoiceInput> = {}): InvoiceInput => ({
  client_id: client, matter_id: matterOf(client).id, supply_date: today(), payment_terms_days: '30', payment_means: 'bank_transfer', notes: '', lines: [line()], ...values,
})
const issue = async (client: string, values?: Partial<InvoiceInput>) => billingApi.issue((await billingApi.createInvoice(draftFor(client, values), key())).id, key())
const change = async (id: string, values: Partial<ClientFormValues>) => {
  const client = await clientsApi.get(id)
  return clientsApi.update(id, clientSchema.parse({ ...clientDefaults(client, 'en'), ...values }) as ClientInput)
}
const recordSent = (id: string, values = {}) => eInvoicingApi.recordSent(id, { sent_on: today(), reference: 'PRV-1', ...values }, key())
const accept = (id: string) => eInvoicingApi.recordAnswer(id, { outcome: 'accepted', answered_on: today(), reason: '' }, key())
const reject = (id: string) => eInvoicingApi.recordAnswer(id, { outcome: 'rejected', answered_on: today(), reason: REASON }, key())
const sendAndAccept = async (id: string) => {
  await recordSent(id)
  return accept(id)
}
const credit = (id: string, line_id: string, occurred_on = today()) =>
  billingApi.credit(id, { kind: 'price_changed', occurred_on, reason: 'Agreed with the client', lines: [{ line_id, net: '100.00' }] }, key())

beforeEach(() => as('partner'))

describe('which papers need an e-invoice', () => {
  it('starts with one of every kind, and says how many need work', async () => {
    const { meta } = await eInvoicingApi.list({})
    expect(meta.total).toBe(db.invoices.filter((i) => !i.draft).length + db.creditNotes.length)
    for (const name of E_INVOICE_FILTERS) {
      const { total } = (await eInvoicingApi.list({ status: name })).meta
      expect(total, name).toBeGreaterThan(0)
      if (name in meta.counts) expect(meta.counts[name as keyof typeof meta.counts], name).toBe(total)
    }
    // Somebody has to be able to send whatever is open in the demo.
    for (const { id } of (await eInvoicingApi.list({ status: 'not_sent' })).data) expect((await eInvoicingApi.get(id)).missing).toEqual([])
  })

  it('needs one for a company and tells the people who send it, but not who issued it', async () => {
    const { id, e_invoice } = await issue(COMPANY)
    expect(e_invoice).toBe('not_sent')
    const told = async () => (await notificationsApi.list()).data.filter((n) => n.url === `/billing/e-invoices/${id}`)
    expect((await told()).every((n) => n.read)).toBe(true)
    as('accountant')
    expect(await told()).toMatchObject([{ title: { en: 'E-invoice to send' }, read: false }])
  })

  it('needs none for a private person, unless they buy for a business of their own', async () => {
    const own = await issue(PRIVATE_PERSON)
    expect(own.e_invoice).toBe('not_required')
    expect(await eInvoicingApi.get(own.id)).toMatchObject({ exemption: 'consumer', send_by: null, can: { send: false, answer: false } })
    expect(await status(recordSent(own.id))).toBe(409)
    await change(PRIVATE_PERSON, { in_business: true })
    expect((await issue(PRIVATE_PERSON)).e_invoice).toBe('not_sent')
    // What was issued before stays as it was.
    expect((await billingApi.invoice(own.id)).e_invoice).toBe('not_required')
  })

  it('needs none before the start date, also for the credit note that comes later', async () => {
    const old = db.invoices.find((i) => i.e_invoice?.exempt === 'before_start')!
    expect((await credit(old.id, old.lines[0]!.id)).e_invoice).toBe('not_required')
    const needed = await issue(COMPANY)
    as('admin')
    const { provider, participant_id } = await settingsApi.eInvoicing()
    await settingsApi.updateEInvoicing({ provider, participant_id, starts_on: addDays(today(), 1), send_within_days: '14' })
    as('partner')
    expect((await issue(COMPANY)).e_invoice).toBe('not_required')
    expect((await billingApi.invoice(needed.id)).e_invoice).toBe('not_sent')
  })

  it('leaves drafts out and shows on them what would be true today', async () => {
    const draft = await billingApi.createInvoice(draftFor(COMPANY), key())
    expect(draft.e_invoice).toBe('not_sent')
    expect(await status(eInvoicingApi.get(draft.id))).toBe(404)
    expect((await eInvoicingApi.list({ search: draft.id })).data).toEqual([])
    expect((await billingApi.cancel(draft.id, 'Not needed any more', key())).e_invoice).toBe('not_required')
  })
})

describe('recording what was sent and what came back', () => {
  it('goes from not sent to accepted, by way of a rejection', async () => {
    const { id } = await issue(COMPANY)
    expect(await status(accept(id))).toBe(409)
    await expect(recordSent(id, { reference: '', sent_on: addDays(today(), 1) })).rejects.toMatchObject({ status: 422, errors: { reference: expect.anything() as unknown, sent_on: expect.anything() as unknown } })
    await expect(recordSent(id, { sent_on: addDays(today(), -1) })).rejects.toMatchObject({ status: 422, errors: { sent_on: expect.anything() as unknown } })
    expect(await recordSent(id)).toMatchObject({ status: 'pending', send_by: null, reference: 'PRV-1', can: { send: false, answer: true } })
    expect(await status(recordSent(id))).toBe(409)
    await expect(eInvoicingApi.recordAnswer(id, { outcome: 'rejected', answered_on: today(), reason: 'no' }, key())).rejects.toMatchObject({ status: 422, errors: { reason: expect.anything() as unknown } })
    expect(await reject(id)).toMatchObject({ status: 'rejected', can: { send: true } })
    await recordSent(id, { reference: 'PRV-2' })
    const { attempts, ...done } = await accept(id)
    expect(done).toMatchObject({ status: 'accepted', reference: 'PRV-2', late: false })
    expect(attempts.map((a) => [a.reference, a.answer?.outcome])).toEqual([['PRV-2', 'accepted'], ['PRV-1', 'rejected']])
    const history = (await billingApi.invoice(id)).activity.map((a) => a.description.en)
    expect(history.filter((text) => text.startsWith('E-invoice'))).toHaveLength(4)
  })

  it('tells the others about a rejection', async () => {
    const { id } = await issue(COMPANY)
    await recordSent(id)
    await reject(id)
    as('accountant')
    expect((await notificationsApi.list()).data.find((n) => n.title.en === 'E-invoice rejected')).toMatchObject({ url: `/billing/e-invoices/${id}`, read: false })
  })

  it('counts a repeated request once', async () => {
    const { id } = await issue(COMPANY)
    const same = key()
    const input = { sent_on: today(), reference: 'PRV-7' }
    await eInvoicingApi.recordSent(id, input, same)
    expect((await eInvoicingApi.recordSent(id, input, same)).attempts).toHaveLength(1)
  })

  it('corrects a wrong answer, until a credit note has been sent', async () => {
    const invoice = await issue(COMPANY)
    expect((await sendAndAccept(invoice.id)).can.answer).toBe(true)
    expect((await reject(invoice.id)).status).toBe('rejected')
    expect((await accept(invoice.id)).attempts).toHaveLength(1)
    const note = await credit(invoice.id, invoice.lines[0]!.id)
    await recordSent(note.id)
    expect((await eInvoicingApi.get(invoice.id)).can.answer).toBe(false)
    expect(await status(reject(invoice.id))).toBe(409)
  })

  it('keeps a credit note back until its invoice is accepted', async () => {
    const invoice = await issue(COMPANY)
    const note = await credit(invoice.id, invoice.lines[0]!.id)
    expect(note).toMatchObject({ e_invoice: 'not_sent', kind: 'price_changed' })
    expect(await eInvoicingApi.get(note.id)).toMatchObject({ corrects: { invoice_id: invoice.id, accepted: false, kind: 'price_changed' }, can: { send: false } })
    expect(await status(recordSent(note.id))).toBe(409)
    await sendAndAccept(invoice.id)
    expect((await recordSent(note.id)).status).toBe('pending')
    expect((await billingApi.invoice(invoice.id)).activity.some((a) => a.description.en.startsWith(`E-invoice of ${note.id}`))).toBe(true)
  })

  it('says what is late, counted from the day of the supply', async () => {
    const { id } = await issue(COMPANY, { supply_date: addDays(today(), -13) })
    expect(await eInvoicingApi.get(id)).toMatchObject({ send_by: addDays(today(), 1), late: false })
    const other = await issue(COMPANY, { supply_date: addDays(today(), -15) })
    const late = async () => (await eInvoicingApi.list({ status: 'late' })).data.map((row) => row.id)
    expect(await late()).toContain(other.id)
    expect(await late()).not.toContain(id)
    await recordSent(other.id)
    expect(await late()).not.toContain(other.id)
  })

  it('counts a credit note from the day of the change, and an invoice never from a day after its issue', async () => {
    const invoice = await issue(COMPANY, { supply_date: addDays(today(), -12) })
    const changed = (days: number) => credit(invoice.id, invoice.lines[0]!.id, addDays(today(), days))
    for (const days of [1, -13]) await expect(changed(days)).rejects.toMatchObject({ status: 422, errors: { occurred_on: expect.anything() as unknown } })
    const note = await changed(-12)
    expect(await eInvoicingApi.get(note.id)).toMatchObject({ send_by: addDays(today(), 2), corrects: { occurred_on: addDays(today(), -12) } })
    const early = await issue(COMPANY, { supply_date: addDays(today(), 20) })
    expect((await eInvoicingApi.get(early.id)).send_by).toBe(addDays(today(), 14))
  })

  it('is for people who bill', async () => {
    const { id } = await issue(COMPANY)
    for (const role of ['consultant', 'hr', 'client'] as const) {
      as(role)
      expect(await status(eInvoicingApi.list({})), role).toBe(403)
      expect(await status(eInvoicingApi.get(id)), role).toBe(403)
      expect(await status(recordSent(id)), role).toBe(403)
    }
  })
})

describe('what an e-invoice contains', () => {
  it('waits for a complete address, then uses it', async () => {
    const { id } = await issue(OLD_RECORD)
    expect(await eInvoicingApi.get(id)).toMatchObject({ missing: [{ side: 'buyer', field: 'city' }, { side: 'buyer', field: 'subdivision' }], can: { send: false } })
    expect(await status(recordSent(id))).toBe(409)
    await change(OLD_RECORD, { address: 'Office 7, Al Qasimi Street', city: 'Al Dhaid', emirate: 'sharjah' })
    expect(await eInvoicingApi.get(id)).toMatchObject({ missing: [], buyer: { city: { en: 'Al Dhaid' }, subdivision: { en: 'Sharjah', ar: 'الشارقة' } }, can: { send: true } })
    // The paper itself still shows the client of the issue date, until somebody sends the corrected details.
    expect((await billingApi.invoice(id)).client.address.en).not.toContain('Al Dhaid')
    await recordSent(id)
    expect((await billingApi.invoice(id)).client.address.en).toBe('Office 7, Al Qasimi Street, Al Dhaid, Sharjah, UAE')
  })

  it('keeps the client as they were, on the paper and on what was sent', async () => {
    const before = (await clientsApi.get(COMPANY)).name.en
    const invoice = await issue(COMPANY)
    const draft = await billingApi.createInvoice(draftFor(COMPANY), key())
    await sendAndAccept(invoice.id)
    await change(COMPANY, { name_en: 'Another Name LLC' })
    expect((await billingApi.invoice(invoice.id)).client.name.en).toBe(before)
    expect((await eInvoicingApi.get(invoice.id)).buyer.name.en).toBe(before)
    expect((await billingApi.invoice(draft.id)).client.name.en).toBe('Another Name LLC')
    const note = await credit(invoice.id, invoice.lines[0]!.id)
    expect((await eInvoicingApi.get(note.id)).buyer.name.en).toBe('Another Name LLC')
  })

  it('keeps the provider it was sent through, when the firm changes to another one', async () => {
    const [sent, open] = [await issue(COMPANY), await issue(COMPANY)]
    const { provider, seller } = await recordSent(sent.id)
    as('admin')
    await settingsApi.updateEInvoicing({ provider: 'Sample Provider', participant_id: '1009999999', starts_on: '', send_within_days: '14' })
    as('partner')
    expect(await eInvoicingApi.get(sent.id)).toMatchObject({ provider, seller: { electronic_address: seller.electronic_address } })
    expect(await eInvoicingApi.get(open.id)).toMatchObject({ provider: 'Sample Provider', seller: { electronic_address: '0235:1009999999' } })
  })

  it('never has what people typed on a line, or the title of a hidden matter', async () => {
    const { id } = await issue(COMPANY, { lines: [line({ description: 'Advice about the SECRET merger' })], notes: 'SECRET note' })
    const sent = await eInvoicingApi.get(id)
    expect(JSON.stringify(sent)).not.toContain('SECRET')
    expect(sent.lines[0]).toMatchObject({ item: { en: 'Legal consultancy services' }, unit: 'one', net: '1000.00', vat: '50.00', total: '1050.00' })
    expect((await billingApi.invoice(id)).lines[0]!.description!.en).toContain('SECRET')
    as('accountant')
    const hidden = db.matters.filter((m) => m.confidential)
    const all = await eInvoicingApi.list({ sort: 'id' })
    const pages = await Promise.all(Array.from({ length: all.meta.last_page }, (_, i) => eInvoicingApi.list({ sort: 'id', page: i + 1 })))
    const answers = JSON.stringify(await Promise.all(pages.flatMap((page) => page.data).map((row) => eInvoicingApi.get(row.id))))
    expect(answers).toContain('"restricted":true')
    for (const { id: matter, title } of hidden) {
      expect(answers).not.toContain(matter)
      expect(answers).not.toContain(title.en)
    }
  })

  it('has the totals of the paper, and hours by the hour', async () => {
    for (const row of (await eInvoicingApi.list({ kind: 'invoice' })).data) {
      const [sent, paper] = [await eInvoicingApi.get(row.id), await billingApi.invoice(row.id)]
      expect(sent.totals).toEqual(paper.totals)
      expect(sent.lines.map((l) => [l.quantity, l.unit])).toEqual(paper.lines.map((l) => [l.quantity, l.kind === 'time' ? 'hour' : 'one']))
    }
  })

  it('works out the address on the network and the marks', async () => {
    const seen = async (values: Partial<ClientFormValues>) => {
      await change(COMPANY, values)
      return eInvoicingApi.get((await issue(COMPANY)).id)
    }
    expect(await seen({ participant_id: '1002004203' })).toMatchObject({ buyer: { electronic_address: '0235:1002004203', on_network: true }, marks: [] })
    expect(await seen({ participant_id: '' })).toMatchObject({ buyer: { electronic_address: '0235:9900000098', on_network: false } })
    expect(await seen({ licence_authority: 'dmcc' })).toMatchObject({ marks: ['free_zone'] })
    const abroad = { country: 'SA', city: 'Riyadh', region: 'Riyadh Province', licence_authority: 'other' }
    expect(await seen({ ...abroad, participant_id: '1002004203' })).toMatchObject({
      buyer: { electronic_address: '0235:9900000099', on_network: false, country: 'SA', subdivision: { en: 'Riyadh Province' } }, marks: ['export'], missing: [],
    })
    expect(await seen({ ...abroad, region: '' })).toMatchObject({ missing: [{ side: 'buyer', field: 'subdivision' }] })
  })
})

describe('the details of a client', () => {
  it('need a city and, in the UAE, an emirate', async () => {
    const client = await clientsApi.get(COMPANY)
    const input = clientDefaults(client, 'en')
    expect(clientSchema.safeParse({ ...input, city: '', emirate: '' }).error?.issues.map(({ path }) => path[0])).toEqual(expect.arrayContaining(['city', 'emirate']))
    const raw = { ...input, city: '', emirate: '', participant_id: '12', trn: '34' } as unknown as ClientInput
    await expect(clientsApi.update(COMPANY, raw)).rejects.toMatchObject({
      status: 422, errors: Object.fromEntries(['city', 'emirate', 'participant_id', 'trn'].map((field) => [field, expect.anything() as unknown])),
    })
  })

  it('keep only what fits the country and the kind of client', async () => {
    const abroad = await change(COMPANY, { country: 'SA', city: 'Riyadh', region: 'Riyadh Province', participant_id: '1002004203' })
    expect(abroad).toMatchObject({ country: 'SA', emirate: null, participant_id: null, region: { en: 'Riyadh Province' } })
    const back = await change(COMPANY, { country: 'AE', city: 'Dubai', emirate: 'dubai', participant_id: '1002004203' })
    expect(back).toMatchObject({ emirate: 'dubai', participant_id: '1002004203', region: { en: '' } })
    const trader = await change(PRIVATE_PERSON, { in_business: true, trn: '100999999900003' })
    expect(trader.individual).toMatchObject({ in_business: true, trn: '100999999900003' })
    expect((await change(PRIVATE_PERSON, { in_business: false })).individual).toMatchObject({ in_business: false, trn: null })
  })

  it('reopen the KYC file only when they say who the client is', async () => {
    const approved = db.clients.find((c) => c.type === 'company' && c.kyc.decisions.at(-1)?.decision === 'approved')!.id
    const now = (await clientsApi.get(approved)).kyc_status
    const tax = await change(approved, { city: 'Ajman', emirate: 'ajman', trn: '100999999900003', participant_id: '1009999999' })
    expect(tax.kyc_status).toBe(now)
    expect((await change(approved, { name_en: 'Another Name LLC' })).kyc_status).toBe('pending')
  })
})

describe('the settings for e-invoices', () => {
  const input = { provider: 'Sample Provider', participant_id: '1009999999', starts_on: '', send_within_days: '14' }
  const errors = (fields: string[]) => ({ status: 422, errors: Object.fromEntries(fields.map((field) => [field, expect.anything() as unknown])) })

  it('belong to an administrator, and check what they are given', async () => {
    expect(await status(settingsApi.eInvoicing())).toBe(403)
    as('admin')
    await expect(settingsApi.updateEInvoicing({ ...input, provider: '', participant_id: '', starts_on: today() })).rejects.toMatchObject(errors(['provider', 'participant_id']))
    await expect(settingsApi.updateEInvoicing({ ...input, participant_id: '12', starts_on: addDays(today(), -1), send_within_days: '0' })).rejects.toMatchObject(errors(['participant_id', 'starts_on', 'send_within_days']))
    // The firm still has e-invoices to send, also when no new ones are to follow.
    await expect(settingsApi.updateEInvoicing({ ...input, provider: '', participant_id: '' })).rejects.toMatchObject(errors(['provider', 'participant_id']))
    const { starts_on } = await settingsApi.eInvoicing()
    // The present date may stay, although it is in the past.
    await settingsApi.updateEInvoicing({ ...input, starts_on: starts_on!, send_within_days: '10' })
    const [latest] = await settingsApi.activity('e_invoicing')
    expect(latest!.description.en).toBe('Changed: service provider, e-invoicing number, days to send')
    expect(JSON.stringify(latest)).not.toContain('Sample Provider')
  })

  it('have the official dates with them', async () => {
    as('admin')
    expect((await settingsApi.eInvoicing()).official_dates).toEqual([
      { size: 'large', appoint_by: '2026-10-30', required_from: '2027-01-01' }, { size: 'small', appoint_by: '2027-03-31', required_from: '2027-07-01' },
    ])
  })
})

describe('invoices of suppliers', () => {
  beforeEach(() => as('accountant'))
  const bill = (values = {}) => ({
    supplier: 'Sample Print LLC', trn: '100999999900003', number: 'SP-1', issued_on: today(), due_on: addDays(today(), 30), net: '99.99', tax_category: 'standard',
    vat: '', file: null, ...values,
  })
  const enter = (values = {}) => accountingApi.saveSupplierInvoice(undefined, bill(values), key())
  const pay = (id: string, values = {}) => accountingApi.paySupplierInvoice(id, {
    date: today(), description: 'Printing', account_id: accountId('5230'), paid_from: accountId('1110'), reference: 'FT-9', ...values,
  }, key())
  const refusedFor = (field: string) => ({ status: 422, errors: { [field]: expect.anything() as unknown } })
  const books = () => reports.reconciliation('', '').checks.filter((row) => !row.matches)

  it('take the VAT of the invoice when it is rounded in another way, and nothing more', async () => {
    expect(await enter()).toMatchObject({ vat: '5.00', vat_typed: null, total: '104.99', status: 'open' })
    expect(await enter({ number: 'SP-2', vat: '5.01' })).toMatchObject({ vat: '5.01', vat_typed: '5.01', total: '105.00' })
    await expect(enter({ number: 'SP-3', vat: '6.01' })).rejects.toMatchObject(refusedFor('vat'))
    await expect(enter({ number: 'SP-3', trn: '' })).rejects.toMatchObject(refusedFor('trn'))
    expect(await enter({ number: 'SP-3', trn: '', tax_category: 'exempt' })).toMatchObject({ trn: null, vat: '0.00' })
    await expect(enter({ number: 'SP-4', issued_on: addDays(today(), 1) })).rejects.toMatchObject(refusedFor('issued_on'))
    await expect(enter({ number: 'SP-4', due_on: addDays(today(), -1) })).rejects.toMatchObject(refusedFor('due_on'))
  })

  it('are entered once, unless the first one was refused', async () => {
    const { id } = await enter()
    await expect(enter({ number: ' sp-1 ' })).rejects.toMatchObject(refusedFor('number'))
    expect((await enter({ trn: '100999999800003' })).status).toBe('open')
    expect((await accountingApi.saveSupplierInvoice(id, bill({ net: '80.00' }), key())).total).toBe('84.00')
    await expect(accountingApi.refuseSupplierInvoice(id, 'no', key())).rejects.toMatchObject(refusedFor('reason'))
    expect(await accountingApi.refuseSupplierInvoice(id, 'The amount is wrong', key())).toMatchObject({ status: 'refused', can: { pay: false, edit: false } })
    expect(await status(pay(id))).toBe(409)
    expect((await enter()).status).toBe('open')
  })

  it('reach the books with their payment, and leave them when it is reversed', async () => {
    const { id } = await enter({ vat: '5.01' })
    const vat = () => Number(reports.vat(today(), today()).input_vat)
    const before = vat()
    await expect(pay(id, { date: addDays(today(), -1) })).rejects.toMatchObject(refusedFor('date'))
    const paid = await pay(id)
    expect(paid).toMatchObject({ status: 'paid', expense_id: expect.stringMatching(/^OEX-/) as unknown })
    expect(vat() - before).toBeCloseTo(5.01, 2)
    const expense = (await accountingApi.expenses({ search: paid.expense_id! })).data[0]!
    expect(expense).toMatchObject({ payee: 'Sample Print LLC', total: '105.00', supplier_invoice: { id, number: 'SP-1' } })
    expect(await status(pay(id))).toBe(409)
    expect(books()).toEqual([])
    await accountingApi.reverseExpense(expense.id, 'Paid from the wrong account', key())
    expect(books()).toEqual([])
    const open = async () => (await accountingApi.supplierInvoices({ search: id })).data[0]!
    expect(await open()).toMatchObject({ status: 'open', expense_id: null, can: { pay: true } })
    expect((await pay(id)).expense_id).not.toBe(expense.id)
  })

  it('are never paid in a closed month', async () => {
    const day = `${db.closedThrough}-10`
    const { id } = await enter({ issued_on: day, due_on: '' })
    await expect(pay(id, { date: day })).rejects.toMatchObject(refusedFor('date'))
    expect((await pay(id)).status).toBe('paid')
  })

  it('stay with accounting', async () => {
    as('consultant')
    expect(await status(accountingApi.supplierInvoices({}))).toBe(403)
    expect(await status(enter())).toBe(403)
  })
})
