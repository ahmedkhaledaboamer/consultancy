import { beforeEach, describe, expect, it } from 'vitest'
import { advocatesApi } from '@/features/advocates/api'
import { casesApi } from '@/features/cases/api'
import { dashboardApi } from '@/features/dashboard/api'
import { documentsApi } from '@/features/documents/api'
import { deadlinesApi } from '@/features/deadlines/api'
import { hearingsApi } from '@/features/hearings/api'
import type { HearingInput, OutcomeInput } from '@/features/hearings/types'
import { notificationsApi } from '@/features/notifications/api'
import { searchApi } from '@/features/search/api'
import { tasksApi } from '@/features/tasks/api'
import type { Role } from '@/lib/permissions'
import { db, session } from './db'
import { addDays, today } from './db/clock'

// The court rules the Laravel API must keep, checked through the same services the screens use.

const as = (role: Role) => session.start(db.users.find((user) => user.demo && user.role === role)!.id)
const inDays = (days: number) => addDays(today(), days)
const REASON = 'Checked against the file'
const refused = (field: string) => ({ status: 422, errors: { [field]: [expect.any(String)] } })
const PDF = '%PDF-1.4 proof'
const FILE = new File([PDF], 'proof.pdf', { type: 'application/pdf' })

const hearing = (values: Partial<HearingInput>): HearingInput => ({
  case_id: 'CASE-003', date: inDays(3), time: '09:00', duration_minutes: '60', type_id: 'pleadings', court_id: 'dubai_labour',
  room: '1', video_link: '', advocate_id: 'ADV-003', attendee_ids: [], notes: '', required_documents: [], ...values,
})
const outcome = (values: Partial<OutcomeInput>): OutcomeInput => ({
  result: 'heard', decision: 'Noted', actions: [], next_date: '', next_time: '', next_type_id: '', ...values,
})

beforeEach(() => as('partner'))

describe('advocates and filing', () => {
  const file = { status: 'filed', number: '7001', year: today().slice(0, 4), filed_on: today() } as const

  it('files a case only with an advocate whose licence is valid', async () => {
    await expect(casesApi.changeStatus('CASE-010', file)).rejects.toMatchObject(refused('advocate_id'))
    await expect(casesApi.assignAdvocate('CASE-010', 'ADV-005')).rejects.toMatchObject(refused('advocate_id'))
    expect((await casesApi.get('CASE-010')).advocate).toBeNull()

    await casesApi.assignAdvocate('CASE-010', 'ADV-006')
    const advocate = db.advocates.find((a) => a.id === 'ADV-006')!
    const { licence_expires_on } = advocate
    advocate.licence_expires_on = inDays(-1)
    await expect(casesApi.changeStatus('CASE-010', file)).rejects.toMatchObject(refused('advocate_id'))
    advocate.licence_expires_on = licence_expires_on

    await casesApi.changeStatus('CASE-010', file)
    const filed = await casesApi.get('CASE-010')
    expect(filed).toMatchObject({ status: 'filed', case_number: `7001/${file.year}` })
    // The first level keeps its own number, and the matter shows the new one.
    expect(new Set(filed.levels.map((level) => level.case_number)).size).toBe(2)
    expect(db.matters.find((m) => m.id === filed.matter.id)!.details.case_number).toBe(filed.case_number)
  })

  it('refuses a new hearing for an advocate with an expired licence', async () => {
    await expect(hearingsApi.save(undefined, hearing({ advocate_id: 'ADV-005' }))).rejects.toMatchObject(refused('advocate_id'))
  })

  it('lets only a partner replace an advocate', async () => {
    as('consultant')
    await expect(casesApi.assignAdvocate('CASE-008', 'ADV-001')).rejects.toMatchObject({ status: 403 })
  })

  it('never takes a payment above what is outstanding', async () => {
    as('accountant')
    const payment = { paid_on: today(), method: 'cheque', reference: 'CHQ-1' }
    const agreement = async () => (await advocatesApi.agreements('ADV-005')).find((a) => a.id === 'AFA-007')!
    expect((await agreement()).totals).toMatchObject({ outstanding: '11000.00' })
    await expect(advocatesApi.addPayment('AFA-007', { ...payment, amount: '11000.01' }, 'pay-1')).rejects.toMatchObject(refused('amount'))
    // Sent twice with the same key, as after a lost answer: it counts once.
    await advocatesApi.addPayment('AFA-007', { ...payment, amount: '10999.99' }, 'pay-2')
    await advocatesApi.addPayment('AFA-007', { ...payment, amount: '10999.99' }, 'pay-2')
    expect((await agreement()).totals).toEqual({ agreed: '22000.00', paid: '21999.99', outstanding: '0.01' })
  })

  it('shows an accountant the fees and nothing else', async () => {
    as('accountant')
    for (const request of [() => casesApi.list({}), () => hearingsApi.list({}), () => deadlinesApi.list({}), () => advocatesApi.documents('ADV-002')]) {
      await expect(request()).rejects.toMatchObject({ status: 403 })
    }
    const secret = (await advocatesApi.agreements('ADV-002')).find((a) => a.id === 'AFA-009')!
    expect(secret).toMatchObject({ case: null, matter: { title: null } })
  })
})

describe('files and tasks', () => {
  it('are kept in the documents and tasks modules, with what was uploaded', async () => {
    const { data: file } = await casesApi.addDocument('CASE-003', FILE)
    const document = await documentsApi.get(file.document_id!)
    expect(document).toMatchObject({ title: { en: 'proof' }, category: 'pleading', matter: { id: db.cases.find((c) => c.id === 'CASE-003')!.matter_id } })
    expect(await (await documentsApi.file(document.id, 1)).text()).toBe(PDF)
    expect((await casesApi.documents('CASE-003'))[0]).toMatchObject({ document_id: document.id, name: 'proof.pdf' })
    expect(db.uploads).toEqual([])
    expect(JSON.stringify(await casesApi.activity('CASE-003'))).toContain(document.id)

    await documentsApi.archive(document.id, REASON)
    expect((await casesApi.documents('CASE-003')).map((row) => row.id)).not.toContain(document.id)
  })

  it('refuse a file that is not what its name says, next to the field it was chosen in', async () => {
    const wrong = new File(['plain text'], 'judgment.pdf')
    await expect(casesApi.addDocument('CASE-003', wrong)).rejects.toMatchObject(refused('file'))
    await expect(deadlinesApi.complete('DL-008', { note: '', proof: wrong })).rejects.toMatchObject(refused('proof'))
  })

  it("keep an advocate's own papers with the advocate", async () => {
    const { data: file } = await advocatesApi.addDocument('ADV-002', FILE)
    expect(file).toMatchObject({ document_id: null, name: 'proof.pdf' })
    expect(await (await advocatesApi.documentFile('ADV-002', file.id)).text()).toBe(PDF)
    expect((await advocatesApi.documents('ADV-002'))[0]).toMatchObject({ id: file.id })
  })
})

describe('hearings', () => {
  it('keeps an adjourned hearing and links the next one to it', async () => {
    await expect(hearingsApi.recordOutcome('HRG-002', outcome({ result: 'adjourned' }))).rejects.toMatchObject({
      status: 422, errors: { next_date: expect.any(Array), next_time: expect.any(Array) },
    })
    const done = await hearingsApi.recordOutcome('HRG-002', outcome({
      result: 'adjourned', next_date: inDays(80), next_time: '23:30',
      actions: [{ title: 'Call the expert', assignee_id: 'usr_002', due_on: inDays(4) }],
    }))
    expect(done.state).toBe('adjourned')
    const next = await hearingsApi.get(done.next!.id)
    expect(next).toMatchObject({ state: 'scheduled', starts_at: `${inDays(80)}T23:30:00+04:00`, previous: { id: 'HRG-002' } })
    expect((await hearingsApi.list({ state: 'needs_update' })).map((h) => h.id)).not.toContain('HRG-002')
    await expect(hearingsApi.recordOutcome('HRG-002', outcome({}))).rejects.toMatchObject({ status: 409 })

    const [action] = done.actions
    const { actions } = await hearingsApi.createTask('HRG-002', action!.id)
    expect(actions[0]!.task).toMatchObject({ details: { title: { en: 'Call the expert' }, assignee: { id: 'usr_002' }, due_on: inDays(4) } })
    const task = await tasksApi.get(actions[0]!.task!.id)
    expect(task).toMatchObject({ title: { en: 'Call the expert' }, assignee: { id: 'usr_002' }, due_on: inDays(4), status: 'todo' })
    await expect(hearingsApi.createTask('HRG-002', action!.id)).rejects.toMatchObject({ status: 409 })
  })

  it('refuses the outcome of a hearing that has not started', async () => {
    await expect(hearingsApi.recordOutcome('HRG-010', outcome({}))).rejects.toMatchObject({ status: 409 })
  })

  it('saves over a clash only once it is confirmed', async () => {
    const other = await hearingsApi.get('HRG-006')
    const [date, time] = [other.starts_at.slice(0, 10), '14:30']
    const query = { case_id: 'CASE-003', date, time, duration_minutes: '60', advocate_id: 'ADV-003', attendee_ids: [] }
    const clashes = await hearingsApi.clashes(query)
    expect(clashes.map((c) => [c.role, c.hearing?.id])).toEqual([['advocate', 'HRG-006'], ['consultant', 'HRG-006']])
    expect(await hearingsApi.clashes({ ...query, time: '15:00' })).toEqual([])
    await expect(hearingsApi.save(undefined, hearing({ date, time }))).rejects.toMatchObject({ status: 409 })
    await expect(hearingsApi.save(undefined, hearing({ date, time, confirm_clash: true }))).resolves.toMatchObject({ state: 'scheduled' })
  })
})

describe('confidential matters', () => {
  const SECRET = 'HRG-015'

  it('are absent from every list, search result and alert of someone outside the team', async () => {
    // A deadline of the same confidential case, given to a lawyer on its team.
    const deadline = await deadlinesApi.create({
      case_id: 'CASE-014', title: 'Hidden filing', rule_id: '', trigger: 'Order', trigger_on: today(), start_on: today(), due_on: inDays(2),
      responsible_id: 'usr_008',
    })
    expect((await searchApi.search('Physician termination')).map((hit) => hit.type)).toEqual(expect.arrayContaining(['matter', 'case']))

    as('consultant')
    const answers = JSON.stringify([
      await casesApi.list({ per_page: 100 }), await hearingsApi.list({}), await deadlinesApi.list({ per_page: 100 }),
      await searchApi.search('Physician termination'), await searchApi.search('Hidden filing'),
      await notificationsApi.list(), await dashboardApi.hearings(), await dashboardApi.deadlines(), await advocatesApi.cases('ADV-004'),
    ])
    for (const word of ['Physician termination', 'Hidden filing', 'CASE-014', SECRET]) expect(answers).not.toContain(word)
    for (const request of [() => casesApi.get('CASE-014'), () => hearingsApi.get(SECRET), () => deadlinesApi.get(deadline.id)]) {
      await expect(request()).rejects.toMatchObject({ status: 403 })
    }
  })

  it('only make a person busy in a clash warning', async () => {
    const { starts_at } = await hearingsApi.get(SECRET)
    as('consultant')
    const clashes = await hearingsApi.clashes({
      case_id: 'CASE-003', date: starts_at.slice(0, 10), time: '09:30', duration_minutes: '30', advocate_id: 'ADV-004', attendee_ids: [],
    })
    expect(clashes).toEqual([{ person: expect.any(Object), role: 'advocate', hearing: null }])
  })
})

describe('deadlines', () => {
  it('go from a judgment to Unverified, then to Verified', async () => {
    as('consultant')
    const judgment = await casesApi.addJudgment('CASE-003', {
      issued_on: today(), summary: 'Claim allowed', outcome: 'won', amount_awarded: '90000.00', document: FILE,
    })
    expect(judgment.document).toMatchObject({ name: FILE.name, size: FILE.size })
    const [suggestion] = judgment.suggestions
    await casesApi.reviewSuggestions('CASE-003', judgment.id, [suggestion!.rule.id])
    const { data } = await deadlinesApi.list({ case: 'CASE-003', status: 'open', verification: 'unverified' })
    expect(data).toEqual([expect.objectContaining({ due_on: suggestion!.due_on, verification: 'unverified' })])
    expect((await casesApi.judgments('CASE-003'))[0]!.suggestions).toEqual([])

    const { id } = data[0]!
    as('admin')
    await expect(deadlinesApi.verify(id)).rejects.toMatchObject({ status: 403 })
    as('consultant')
    await deadlinesApi.verify(id)
    expect(await deadlinesApi.get(id)).toMatchObject({ verification: 'verified', verified: { by: { id: 'usr_003' }, at: expect.any(String) } })
  })

  it('lose their verification when a date changes, and keep the reason', async () => {
    const before = await deadlinesApi.get('DL-003')
    expect(before.verification).toBe('verified')
    const dates = { start_on: before.start_on, due_on: addDays(before.due_on, 1) }
    await expect(deadlinesApi.changeDates('DL-003', { ...dates, reason: '' })).rejects.toMatchObject(refused('reason'))
    await deadlinesApi.changeDates('DL-003', { ...dates, reason: REASON })
    const after = await deadlinesApi.get('DL-003')
    expect(after).toMatchObject({ verification: 'unverified', verified: null, due_on: dates.due_on })
    expect(after.history).toContainEqual(expect.objectContaining({
      type: 'dates_changed', reason: expect.objectContaining({ en: REASON }),
      dates: { from: { start_on: before.start_on, due_on: before.due_on }, to: dates },
    }))
  })

  it('need a note or proof to be completed', async () => {
    await expect(deadlinesApi.complete('DL-008', { note: ' ', proof: null })).rejects.toMatchObject(refused('note'))
    await deadlinesApi.complete('DL-008', { note: '', proof: FILE })
    expect((await deadlinesApi.get('DL-008')).status).toBe('completed')
    await expect(deadlinesApi.verify('DL-008')).rejects.toMatchObject({ status: 409 })
  })

  it('warn the responsible person, and the partner once overdue', async () => {
    const titles = async () => (await notificationsApi.list()).data.filter((n) => n.url === '/deadlines/DL-011').map((n) => n.title.en)
    expect(await titles()).toEqual(['Escalated: deadline overdue'])
    as('consultant')
    expect(await titles()).toEqual(['Deadline overdue'])
    await deadlinesApi.complete('DL-011', { note: 'Paid', proof: null })
    expect(await titles()).toEqual([])
  })

  it.each([[14, 'day_14', 'Deadline in 14 days'], [7, 'day_7', 'Deadline in 7 days'], [3, 'day_3', 'Deadline in 3 days'], [1, 'day_1', 'Deadline tomorrow'], [15, 'later', undefined]])(
    'with %i days left are %s', async (days, urgency, alert) => {
      const { id } = await deadlinesApi.create({
        case_id: 'CASE-001', title: 'Reply', rule_id: '', trigger: 'Order', trigger_on: today(), start_on: today(), due_on: inDays(days), responsible_id: 'usr_002',
      })
      expect(await deadlinesApi.get(id)).toMatchObject({ urgency, days_remaining: days })
      expect((await notificationsApi.list()).data.find((n) => n.url === `/deadlines/${id}`)?.title.en).toBe(alert)
    })
})
