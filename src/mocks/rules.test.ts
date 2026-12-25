import { beforeEach, describe, expect, it } from 'vitest'
import { clientsApi } from '@/features/clients/api'
import { conflictsApi } from '@/features/conflicts/api'
import { dashboardApi } from '@/features/dashboard/api'
import { mattersApi } from '@/features/matters/api'
import { CLOSING_ITEMS } from '@/features/matters/types'
import { api } from '@/lib/api-client'
import type { Role } from '@/lib/permissions'
import { db, session } from './db'
import { normalize } from './text'

// The rules the Laravel API must keep, checked through the same services the screens use.

const as = (role: Role) => session.start(db.users.find((user) => user.demo && user.role === role)!.id)
const matter = (title: string) => db.matters.find((m) => m.title.en === title)!
const REASON = 'Checked against the file'

beforeEach(() => as('partner'))

describe('Arabic matching', () => {
  it.each([
    ['أحمد', 'احمد'], ['إبراهيم', 'ابراهيم'], ['آمنة', 'امنه'], ['فاطمة', 'فاطمه'], ['مصطفى', 'مصطفي'],
  ])('treats %s and %s as the same', (left, right) => {
    expect(normalize(left)).toBe(normalize(right))
  })

  it.each([
    ['ابراهيم العنبرى', 'opponent'],
    ['فاطمه النورى', 'client'],
    ['Ibrahim Al Anbari', 'opponent'],
  ])('finds %s', async (name, role) => {
    const check = await conflictsApi.run({ name, identifier: '' })
    expect(check.matches[0]).toMatchObject({ role, level: 'exact', score: 100 })
  })

  it('finds a client by licence number', async () => {
    const client = db.clients.find((c) => c.id === 'CL-1010')!
    const { licence_number } = (await clientsApi.get('CL-1010')).company!
    const check = await conflictsApi.run({ name: '', identifier: licence_number })
    expect(check.matches.some((match) => match.name?.en === client.name.en && match.matched_on === 'identifier')).toBe(true)
  })

  it('finds nothing for an unknown name', async () => {
    expect((await conflictsApi.run({ name: 'Zzyzx Quorum', identifier: '' })).matches).toEqual([])
  })
})

describe('activation', () => {
  it('is refused with every missing item, then allowed once each one is settled', async () => {
    const { id, client_id } = matter('Guardianship advice')
    await expect(mattersApi.changeStatus(id, { status: 'active' })).rejects.toMatchObject({
      status: 422,
      errors: { conflict_check: [expect.any(String)], client_kyc: [expect.any(String)] },
    })
    expect(matter('Guardianship advice').status).toBe('conflict_review')

    const check = await conflictsApi.run({ matter_id: id })
    await expect(conflictsApi.decide(check.id, { decision: 'clear', reason: '' })).rejects.toMatchObject({ status: 422 })
    await conflictsApi.decide(check.id, { decision: 'clear', reason: REASON })
    const half = await mattersApi.changeStatus(id, { status: 'active' }).catch((error: unknown) => error)
    expect(half).toMatchObject({ status: 422 })
    expect(Object.keys((half as { errors: object }).errors)).toEqual(['client_kyc'])

    await clientsApi.decideKyc(client_id, { decision: 'approved', reason: REASON })
    expect((await mattersApi.changeStatus(id, { status: 'active' })).status).toBe('active')
  })

  it('asks for a new check when a party is added after clearance', async () => {
    const { id } = matter('Kitchen staff wage complaint')
    await mattersApi.saveParty(id, undefined, {
      role: 'related_party', relation: 'witness', type: 'individual',
      name_en: 'Omar Zidane', name_ar: '', identifier: '', phone: '', email: '',
    })
    const saved = await mattersApi.get(id)
    expect(saved.conflict.state).toBe('outdated')
    expect(saved.activation.find((r) => r.key === 'conflict_check')!.met).toBe(false)
  })

  it('leaves the final decision on a referred check to a partner', async () => {
    const check = db.conflictChecks.find((c) => c.status === 'partner_review')!
    as('consultant')
    expect((await conflictsApi.get(check.id)).allowed_decisions).toEqual([])
    await expect(conflictsApi.decide(check.id, { decision: 'clear', reason: REASON })).rejects.toBeDefined()
  })
})

describe('confidential matters', () => {
  const secret = () => matter('Board restructuring')

  it('stay out of everything a consultant outside the team can read', async () => {
    as('consultant')
    const { id, client_id, title } = secret()
    await expect(mattersApi.get(id)).rejects.toMatchObject({ status: 403 })
    await expect(mattersApi.activity(id)).rejects.toMatchObject({ status: 403 })
    const answers = await Promise.all([
      mattersApi.list({ per_page: 100 } as never),
      mattersApi.list({ client: client_id }),
      mattersApi.board({}),
      api.get('/search', { params: { q: title.en } }),
      api.get('/notifications'),
      clientsApi.activity(client_id),
      conflictsApi.list({ search: '' }),
    ])
    for (const answer of answers) {
      expect(JSON.stringify(answer)).not.toContain(id)
      expect(JSON.stringify(answer)).not.toContain(title.en)
    }
  })

  it('are named to the accountant only as confidential', async () => {
    as('accountant')
    const hidden = db.matters.filter((m) => m.confidential)
    const answer = JSON.stringify([await dashboardApi.unbilledTime(), await dashboardApi.overdueInvoices()])
    for (const { id, title } of hidden) {
      expect(answer).not.toContain(id)
      expect(answer).not.toContain(title.en)
    }
  })

  it('hide the name behind a conflict match and leave the decision to a partner', async () => {
    as('consultant')
    const check = await conflictsApi.run({ name: 'منتجعات كثبان اللؤلؤ', identifier: '' })
    const hidden = check.matches.find((match) => match.name === null)!
    expect(hidden).toMatchObject({ name: null, client_id: null })
    expect(JSON.stringify(check.matches)).not.toContain('Pearl Dunes')
    expect(check.allowed_decisions).toEqual(['partner_review'])
  })

  it('stay open to the people who work on them', async () => {
    const own = db.matters.find((m) => m.confidential && m.lawyer_id === 'usr_003')!
    as('consultant')
    expect((await mattersApi.get(own.id)).id).toBe(own.id)
  })
})

describe('closing and archiving', () => {
  it('needs the whole checklist and a note, and is final', async () => {
    const { id } = matter('Kitchen staff wage complaint')
    await expect(mattersApi.changeStatus(id, { status: 'closed', checklist: ['work'], note: REASON })).rejects.toMatchObject({ status: 422 })
    const closed = await mattersApi.changeStatus(id, { status: 'closed', checklist: [...CLOSING_ITEMS], note: REASON })
    expect(closed).toMatchObject({ status: 'closed', allowed_statuses: [] })
    await expect(mattersApi.changeStatus(id, { status: 'active' })).rejects.toMatchObject({ status: 409 })
  })

  it('archives a client only without open matters, and keeps the record', async () => {
    await expect(clientsApi.archive('CL-1010', REASON)).rejects.toMatchObject({ status: 422 })
    expect((await clientsApi.get('CL-1004')).status).toBe('archived')
    await clientsApi.restore('CL-1004')
    expect((await clientsApi.get('CL-1004')).status).toBe('active')
    await clientsApi.archive('CL-1004', REASON)
    expect(db.clients).toHaveLength(25)
  })
})
