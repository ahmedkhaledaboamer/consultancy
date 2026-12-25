import { HttpHandler } from 'msw'
import { describe, expect, it } from 'vitest'
import { billingApi } from '@/features/billing/api'
import { documentsApi } from '@/features/documents/api'
import { portalApi } from '@/features/portal/api'
import { api, type Paginated } from '@/lib/api-client'
import { db, session } from './db'
import { addDays, nowIso, today } from './db/clock'
import { handlers } from './handlers'

// What a client can reach, and above all what a client cannot.

const OMAR = 'usr_006' // of CL-1001
const NABIL = 'usr_009' // of CL-1006
const signIn = (id: string) => session.start(id)
const status = (promise: Promise<unknown>) => promise.then(() => 200, (error: { status: number }) => error.status)
const matterOf = (client: string, matterStatus = 'active') => db.matters.find((m) => m.client_id === client && m.status === matterStatus && !m.confidential)!

/** Every answer the portal can give this person, as one text. */
async function everything(): Promise<string> {
  const answers: unknown[] = [await portalApi.summary(), await api.get('/notifications')]
  const [matters, documents, invoices] = [await portalApi.matters({}), await portalApi.documents({}), await portalApi.invoices({})]
  answers.push(matters, documents, invoices)
  for (const matter of matters.data) answers.push(await portalApi.matter(matter.id))
  for (const invoice of invoices.data) answers.push(await portalApi.invoice(invoice.id))
  return JSON.stringify(answers)
}

describe('client portal', () => {
  it('answers a client with 403 or 404 at every address of the staff', async () => {
    signIn(OMAR)
    const own = /\/(portal|auth|notifications|demo|sanctum)/
    const checked: string[] = []
    // The first handlers only show the states of a page for review, and answer nothing themselves.
    for (const handler of handlers) {
      if (!(handler instanceof HttpHandler)) continue
      const { method, path } = handler.info
      if (typeof path !== 'string' || typeof method !== 'string' || own.test(path) || path.endsWith('/*')) continue
      const place = path.replace('*/api/v1', '').replaceAll(/:\w+/g, (name) => (path.includes('/clients') && name === ':id' ? 'CL-1001' : 'x'))
      const response = await fetch(`http://localhost:3000/api/v1${place}`, {
        method, headers: { 'Content-Type': 'application/json' }, ...(method !== 'GET' && { body: '{}' }),
      })
      expect([403, 404], `${method} ${place}`).toContain(response.status)
      checked.push(place)
    }
    expect(checked.length).toBeGreaterThan(150)
  }, 60_000)

  it('gives staff nothing at the addresses of the portal', async () => {
    for (const user of db.users.filter((u) => u.role !== 'client')) {
      signIn(user.id)
      expect(await status(portalApi.summary()), user.id).toBe(403)
      expect(await status(portalApi.documents({})), user.id).toBe(403)
    }
  })

  it('keeps clients apart', async () => {
    const mine = matterOf('CL-1001')
    const other = matterOf('CL-1006')
    const invoice = db.invoices.find((i) => i.matter_id === other.id && !i.draft)!
    signIn(OMAR)
    expect((await portalApi.matters({})).data.map((m) => m.id)).toContain(mine.id)
    expect(await status(portalApi.matter(other.id))).toBe(404)
    expect(await status(portalApi.invoice(invoice.id))).toBe(404)
    const text = await everything()
    for (const row of db.matters.filter((m) => m.client_id !== 'CL-1001')) expect(text).not.toContain(row.id)
    for (const row of db.clients.filter((c) => c.id !== 'CL-1001')) expect(text).not.toContain(row.name.en)
    signIn(NABIL)
    expect(await status(portalApi.invoice(invoice.id))).toBe(200)
    expect(await status(portalApi.matter(mine.id))).toBe(404)
    const shared = db.documents.find((d) => d.client_id === 'CL-1001' && d.shared)!
    expect(await status(portalApi.documentFile(shared.id))).toBe(404)
    // Also no message of somebody else, by guessing its number.
    for (const { id } of db.notifications) expect(await status(api.post(`/notifications/${id}/read`)), id).toBe(404)
  })

  it('leaves out drafts, notes, descriptions of time and anything about people of the firm', async () => {
    const issued = db.invoices.find((i) => i.matter_id === matterOf('CL-1001').id && !i.draft)!
    issued.notes = { en: 'INTERNAL-NOTE', ar: 'INTERNAL-NOTE' }
    issued.lines.push({ ...issued.lines[0]!, id: 'L9', kind: 'time', quantity: '1:30', net: 300, discount: 0, vat: 15, description: { en: 'SECRET-TIME', ar: 'SECRET-TIME' } })
    const draft = { ...structuredClone(issued), id: 'INV-2026-0999', draft: true }
    db.invoices.push(draft, { ...structuredClone(draft), id: 'INV-2026-0998', cancelled: { reason: { en: 'CANCELLED', ar: 'CANCELLED' }, by: 'usr_002', at: nowIso() } })
    signIn(OMAR)
    const text = await everything()
    for (const secret of ['INTERNAL-NOTE', 'SECRET-TIME', 'INV-2026-0999', 'INV-2026-0998', 'CANCELLED', 'usr_', 'conflict', 'recorded_by', 'activity', 'risk']) {
      expect(text, secret).not.toContain(secret)
    }
    expect((await portalApi.invoice(issued.id)).lines.some((l) => l.description?.en.startsWith('Professional services'))).toBe(true)
    expect(await status(portalApi.invoice(draft.id))).toBe(404)
  })

  it('hides a confidential matter and everything on it, also from its own client', async () => {
    const matter = matterOf('CL-1001')
    signIn(OMAR)
    expect((await portalApi.invoices({})).data.some((i) => i.matter.id === matter.id)).toBe(true)
    matter.confidential = true
    expect(await status(portalApi.matter(matter.id))).toBe(404)
    expect(await everything()).not.toContain(matter.id)
  })

  it('leaves no trace of a matter that becomes confidential: hearings, money, files, messages and totals', async () => {
    const matter = db.matters.find((m) => m.client_id === 'CL-1006' && db.fundMovements.some((row) => row.matter_id === m.id))!
    const document = db.documents.find((d) => d.matter_id === matter.id && !d.confidential && !d.archived)!
    signIn('usr_002')
    await documentsApi.share(document.id, true)
    const invoices = db.invoices.filter((i) => i.matter_id === matter.id && !i.draft).map((i) => i.id)
    const traces = [matter.id, matter.title.en, document.id, document.title.en, 'A document was shared with you', ...invoices]

    signIn(NABIL)
    const before = await portalApi.summary()
    expect(before).toMatchObject({ documents: 1, next_hearing: { matter: { id: matter.id } } })
    expect(Number(before.held)).toBeGreaterThan(0)
    const seen = await everything()
    for (const trace of traces) expect(seen).toContain(trace)

    matter.confidential = true
    const after = await portalApi.summary()
    expect(after).toMatchObject({ documents: 0, held: '0.00', open_matters: before.open_matters - 1 })
    expect(Number(after.outstanding)).toBeLessThan(Number(before.outstanding))
    const left = await everything()
    for (const trace of [...traces, before.next_hearing!.id, before.held]) expect(left, trace).not.toContain(trace)
    expect(await status(portalApi.documentFile(document.id))).toBe(404)
    for (const id of invoices) expect(await status(portalApi.invoice(id)), id).toBe(404)
  })

  it('shows shared documents only, as they were when they were shared', async () => {
    const matter = matterOf('CL-1001')
    const own = db.documents.filter((d) => d.client_id === 'CL-1001' && d.matter_id === matter.id)
    const shared = own.find((d) => d.shared && !d.confidential)!
    const listed = async () => (await portalApi.documents({})).data.map((d) => d.id)
    signIn(OMAR)
    for (const d of db.documents.filter((row) => !row.shared)) expect(await status(portalApi.documentFile(d.id)), d.id).toBe(404)
    expect(await listed()).toContain(shared.id)
    expect((await portalApi.documentFile(shared.id)).size).toBeGreaterThan(0)
    // A newer version stays inside until the document is shared again.
    const before = (await portalApi.documents({})).data.find((d) => d.id === shared.id)!
    shared.versions.push({ ...shared.versions.at(-1)!, number: 9, file_name: 'newer-draft.pdf', at: `${addDays(today(), 1)}T00:00:00+04:00` })
    expect((await portalApi.documents({})).data.find((d) => d.id === shared.id)!.file_name).toBe(before.file_name)
    shared.confidential = true
    expect(await listed()).not.toContain(shared.id)
    expect(await status(portalApi.documentFile(shared.id))).toBe(404)
    shared.confidential = false
    shared.archived = { reason: { en: '', ar: '' }, by: 'usr_002', at: nowIso() }
    expect(await listed()).not.toContain(shared.id)
  })

  it('tells the people of the client about news, without saying what it is', async () => {
    const document = db.documents.find((d) => d.matter_id === matterOf('CL-1001').id && d.shared && !d.confidential)!
    signIn('usr_002')
    await documentsApi.share(document.id, true)
    const news = async (user: string) => {
      signIn(user)
      return (await api.get<Paginated<{ title: { en: string }; body: { en: string }; url: string }>>('/notifications')).data
    }
    const [first] = await news(OMAR)
    expect(first).toMatchObject({ title: { en: 'A document was shared with you' }, url: '/portal/documents' })
    expect(JSON.stringify(first)).not.toContain(document.title.en)
    expect(await news(NABIL)).toEqual([])
  })

  it('announces an issued invoice to its own client only', async () => {
    const draft = db.invoices.find((i) => i.draft && !i.cancelled)!
    const client = db.matters.find((m) => m.id === draft.matter_id)!.client_id
    db.users.find((u) => u.id === NABIL)!.client_id = client
    signIn('usr_002')
    await billingApi.issue(draft.id, 'portal-issue')
    signIn(NABIL)
    const { data } = await api.get<Paginated<{ url: string }>>('/notifications')
    expect(data.map((n) => n.url)).toContain(`/portal/invoices/${draft.id}`)
    expect(await status(portalApi.invoice(draft.id))).toBe(200)
  })
})
