import { http, HttpResponse } from 'msw'
import {
  DEADLINE_STATUSES, URGENCIES, VERIFICATIONS, type DeadlineRule, type DeadlineSuggestion,
} from '@/features/deadlines/types'
import type { LocalizedText } from '@/lib/types'
import { canSeeMatter, typed } from '../access'
import { db, persist } from '../db'
import { nowIso, today } from '../db/clock'
import { isOption, option } from '../db/court-lists'
import type { DbCase, DbDeadline, DbDeadlineRule } from '../db/litigation-types'
import type { DbUser } from '../db/types'
import {
  can, fail, forbidden, guarded, INVALID, invalid, notFound, paginate, readBody, REQUIRED, text, translate, url,
} from '../http'
import {
  applicableRules, calculate, canSeeCase, canSeeDeadline, caseOf, currentLevel, isReadOnly, logCase, matterOf, nextId,
  ruleInForce, suggestDeadlines, suggestion, toDeadline, toDeadlineListItem, visibleDeadlines,
} from '../litigation'
import { addCaseFile, readUpload } from '../litigation-links'
import { normalize } from '../text'
import { isLawyer, reasonError } from './clients'
import { withCase } from './cases'

type Errors = Record<string, LocalizedText>

const DATE = /^\d{4}-\d{2}-\d{2}$/

function withDeadline(
  permission: 'deadlines.view' | 'deadlines.manage' | 'deadlines.verify' | 'cases.reassign',
  handler: (info: { row: DbDeadline; user: DbUser; request: Request }) => Response | Promise<Response>,
) {
  return guarded(permission, ({ request, params, user }) => {
    const row = db.deadlines.find((d) => d.id === params.id)
    if (!row) return notFound(request)
    if (!canSeeDeadline(user, row)) return forbidden(request)
    if (permission !== 'deadlines.view' && (row.completed || matterOf(row).status === 'closed')) {
      return fail(409, translate(request, { en: 'A completed deadline cannot be changed.', ar: 'لا يمكن تعديل موعد مكتمل.' }))
    }
    return handler({ row, user, request })
  })
}

/** Every change goes into the deadline's own history. */
function addEvent(row: DbDeadline, user: DbUser, event: Pick<DbDeadline['history'][number], 'type'> & Partial<DbDeadline['history'][number]>) {
  row.history.push({ reason: null, dates: null, ...event, id: `H-${row.history.length + 1}`, by: user.id, at: nowIso() })
}

function addDeadline(
  user: DbUser,
  row: DbCase,
  values: Pick<DbDeadline, 'title' | 'trigger' | 'start_on' | 'due_on' | 'rule' | 'responsible_id'>,
): DbDeadline {
  const deadline: DbDeadline = {
    ...values, id: nextId('DL', db.deadlines), case_id: row.id, matter_id: row.matter_id, verified: null, completed: null, history: [],
  }
  addEvent(deadline, user, { type: 'created' })
  db.deadlines.push(deadline)
  logCase(user, row, `Deadline added: ${deadline.title.en}`, `أُضيف موعد: ${deadline.title.ar}`)
  return deadline
}

const fromSuggestion = ({ rule, trigger, start_on, due_on }: DeadlineSuggestion, responsible_id: string) => ({
  title: rule.title, rule, trigger, start_on, due_on, responsible_id,
})

function responsibleError(id: unknown, row: { matter_id: string }): LocalizedText | null {
  const user = db.users.find((u) => u.id === id && isLawyer(u))
  if (!user) return REQUIRED
  return canSeeMatter(user, matterOf(row))
    ? null
    : { en: 'This matter is confidential and this person is not on its team.', ar: 'هذا الملف سري وهذا الشخص ليس ضمن فريقه.' }
}

function toRule(row: DbDeadlineRule): DeadlineRule {
  const now = today()
  return {
    id: row.id,
    title: row.title,
    event: option('trigger_events', row.event_id),
    court_type: option('court_types', row.court_type_id),
    days: row.days,
    legal_reference: row.legal_reference,
    effective_from: row.effective_from,
    effective_to: row.effective_to,
    state: ruleInForce(row, now) ? 'current' : row.effective_from > now ? 'future' : 'ended',
  }
}

function readRule(body: Record<string, unknown>, existing?: DbDeadlineRule) {
  const errors: Errors = {}
  if (!text(body.title_en)) errors.title_en = REQUIRED
  if (!text(body.title_ar)) errors.title_ar = REQUIRED
  if (!isOption('trigger_events', body.event_id)) errors.event_id = REQUIRED
  if (!isOption('court_types', body.court_type_id)) errors.court_type_id = REQUIRED
  const days = Number(text(body.days))
  if (!Number.isInteger(days) || days < 1 || days > 3650) errors.days = INVALID
  if (!text(body.legal_reference)) errors.legal_reference = REQUIRED
  const [from, to] = [text(body.effective_from), text(body.effective_to)]
  if (!DATE.test(from)) errors.effective_from = REQUIRED
  if (to && (!DATE.test(to) || to < from)) {
    errors.effective_to = { en: 'The end date must be after the start date.', ar: 'يجب أن يكون تاريخ الانتهاء بعد تاريخ البدء.' }
  }
  const reference = text(body.legal_reference)
  return {
    errors,
    values: {
      title: { en: text(body.title_en), ar: text(body.title_ar) },
      event_id: text(body.event_id),
      court_type_id: text(body.court_type_id),
      days,
      legal_reference: existing && [existing.legal_reference.en, existing.legal_reference.ar].includes(reference) ? existing.legal_reference : typed(reference),
      effective_from: from,
      effective_to: to || null,
    },
  }
}

export const deadlineHandlers = [
  http.get(url('/deadlines'), guarded('deadlines.view', ({ request, user }) => {
    const params = new URL(request.url).searchParams
    const search = normalize(params.get('search')?.trim() ?? '')
    const is = (name: string, value: string | null) => !params.get(name) || params.get(name) === value
    const rows = visibleDeadlines(user)
      .map((d) => toDeadlineListItem(user, d))
      .filter((d) =>
        is('status', d.status) && is('urgency', d.urgency) && is('verification', d.verification) &&
        is('responsible', d.responsible.id) && is('case', d.case.id) && is('matter', d.matter.id) &&
        normalize([d.id, d.title.en, d.title.ar, d.case.case_number ?? '', d.matter.title?.en, d.matter.title?.ar].join(' ')).includes(search),
      )
    return HttpResponse.json(paginate(request, rows, {
      // Open deadlines first, the nearest on top.
      due_on: (d) => `${DEADLINE_STATUSES.indexOf(d.status)}${d.due_on}`,
      title: (d) => translate(request, d.title),
      start_on: (d) => d.start_on,
      verification: (d) => VERIFICATIONS.indexOf(d.verification),
      urgency: (d) => (d.urgency ? URGENCIES.indexOf(d.urgency) : URGENCIES.length),
    }, 'due_on'))
  })),

  // Works a date out without saving anything. The UI never does this itself.
  http.post(url('/deadlines/preview'), guarded('deadlines.manage', async ({ request, user }) => {
    const body = await readBody(request)
    const row = db.cases.find((c) => c.id === body.case_id)
    if (!row || !canSeeCase(user, row)) return invalid(request, { case_id: REQUIRED })
    const on = text(body.trigger_on)
    if (!DATE.test(on)) return invalid(request, { trigger_on: REQUIRED })
    const rules = applicableRules(currentLevel(row).court_id, on)
    return HttpResponse.json({ data: rules.map((rule) => suggestion(rule, on)) })
  })),

  http.post(url('/deadlines'), guarded('deadlines.manage', async ({ request, user }) => {
    const body = await readBody(request)
    const row = db.cases.find((c) => c.id === body.case_id)
    if (!row || !canSeeCase(user, row)) return invalid(request, { case_id: REQUIRED })
    if (isReadOnly(row)) return invalid(request, { case_id: { en: 'A closed case cannot take new deadlines.', ar: 'لا تُضاف مواعيد إلى قضية مغلقة.' } })
    const errors: Errors = {}
    const on = text(body.trigger_on)
    if (!DATE.test(on)) errors.trigger_on = REQUIRED
    const wrongPerson = responsibleError(body.responsible_id, row)
    if (wrongPerson) errors.responsible_id = wrongPerson
    let values: Parameters<typeof addDeadline>[2] | undefined
    if (text(body.rule_id)) {
      const rule = db.deadlineRules.find((r) => r.id === body.rule_id)
      if (!rule || !applicableRules(currentLevel(row).court_id, on).includes(rule)) {
        errors.rule_id = { en: 'This rule does not apply to that court on that date.', ar: 'لا تنطبق هذه القاعدة على هذه المحكمة في ذلك التاريخ.' }
      } else if (!errors.trigger_on) {
        values = fromSuggestion(suggestion(rule, on), text(body.responsible_id))
        if (text(body.title)) values.title = typed(body.title)
      }
    } else {
      for (const field of ['title', 'trigger']) if (!text(body[field])) errors[field] = REQUIRED
      const [start_on, due_on] = [text(body.start_on), text(body.due_on)]
      if (!DATE.test(start_on)) errors.start_on = REQUIRED
      if (!DATE.test(due_on)) errors.due_on = REQUIRED
      else if (due_on < start_on) errors.due_on = { en: 'The due date must be after the start date.', ar: 'يجب أن يكون تاريخ الاستحقاق بعد تاريخ البدء.' }
      values = {
        title: typed(body.title), trigger: { name: typed(body.trigger), date: on }, start_on, due_on, rule: null, responsible_id: text(body.responsible_id),
      }
    }
    if (Object.keys(errors).length > 0) return invalid(request, errors)
    const deadline = addDeadline(user, row, values!)
    persist()
    return HttpResponse.json({ data: toDeadline(user, deadline) }, { status: 201 })
  })),

  http.get(url('/deadlines/:id'), withDeadline('deadlines.view', ({ row, user }) => HttpResponse.json({ data: toDeadline(user, row) }))),

  http.post(url('/deadlines/:id/verify'), withDeadline('deadlines.verify', ({ row, user, request }) => {
    if (row.verified) return fail(409, translate(request, { en: 'This deadline is already verified.', ar: 'هذا الموعد متحقق منه بالفعل.' }))
    row.verified = { by: user.id, at: nowIso() }
    addEvent(row, user, { type: 'verified' })
    logCase(user, caseOf(row), `Deadline verified: ${row.title.en}`, `تم التحقق من الموعد: ${row.title.ar}`)
    persist()
    return HttpResponse.json({ data: toDeadline(user, row) })
  })),

  // The due date the rule gives for another start date.
  http.post(url('/deadlines/:id/recalculate'), withDeadline('deadlines.manage', async ({ row, request }) => {
    const start_on = text((await readBody(request)).start_on)
    if (!DATE.test(start_on)) return invalid(request, { start_on: REQUIRED })
    const rule = db.deadlineRules.find((r) => r.id === row.rule?.id)
    if (!row.rule || !rule) return invalid(request, { start_on: { en: 'No rule applies to this deadline.', ar: 'لا توجد قاعدة لهذا الموعد.' } })
    // The period agreed when the deadline was made, even if the table has changed since.
    return HttpResponse.json({ data: { start_on, due_on: calculate({ ...rule, days: row.rule.days }, start_on) } })
  })),

  http.post(url('/deadlines/:id/dates'), withDeadline('deadlines.manage', async ({ row, user, request }) => {
    const body = await readBody(request)
    const errors: Errors = { ...reasonError(body.reason) }
    const to = { start_on: text(body.start_on), due_on: text(body.due_on) }
    if (!DATE.test(to.start_on)) errors.start_on = REQUIRED
    if (!DATE.test(to.due_on)) errors.due_on = REQUIRED
    else if (to.due_on < to.start_on) errors.due_on = { en: 'The due date must be after the start date.', ar: 'يجب أن يكون تاريخ الاستحقاق بعد تاريخ البدء.' }
    else if (to.start_on === row.start_on && to.due_on === row.due_on) {
      errors.due_on = { en: 'Change at least one date.', ar: 'غيّر تاريخًا واحدًا على الأقل.' }
    }
    if (Object.keys(errors).length > 0) return invalid(request, errors)
    const from = { start_on: row.start_on, due_on: row.due_on }
    Object.assign(row, to)
    // Whoever verified the old dates has not seen these.
    row.verified = null
    addEvent(row, user, { type: 'dates_changed', reason: typed(body.reason), dates: { from, to } })
    logCase(user, caseOf(row), `Deadline dates changed: ${row.title.en}`, `تغيّرت تواريخ الموعد: ${row.title.ar}`)
    persist()
    return HttpResponse.json({ data: toDeadline(user, row) })
  })),

  http.post(url('/deadlines/:id/responsible'), withDeadline('cases.reassign', async ({ row, user, request }) => {
    const { responsible_id } = await readBody(request)
    const error = responsibleError(responsible_id, row)
    if (error) return invalid(request, { responsible_id: error })
    if (responsible_id !== row.responsible_id) {
      row.responsible_id = text(responsible_id)
      const { name } = db.users.find((u) => u.id === responsible_id)!
      addEvent(row, user, { type: 'reassigned', reason: name })
    }
    persist()
    return HttpResponse.json({ data: toDeadline(user, row) })
  })),

  http.post(url('/deadlines/:id/complete'), withDeadline('deadlines.manage', async ({ row, user, request }) => {
    const body = await readBody(request)
    const { upload, error } = readUpload(user, body.proof)
    if (error) return invalid(request, { proof: error })
    const note = text(body.note)
    if (!note && !upload) {
      return invalid(request, { note: { en: 'Write a note or attach proof.', ar: 'اكتب ملاحظة أو أرفق إثباتًا.' } })
    }
    const document_id = upload && addCaseFile(user, caseOf(row), upload, 'proof')
    row.completed = { by: user.id, at: nowIso(), note: note ? typed(note) : null, document_id }
    addEvent(row, user, { type: 'completed', reason: note ? typed(note) : null })
    logCase(user, caseOf(row), `Deadline completed: ${row.title.en}`, `اكتمل الموعد: ${row.title.ar}`)
    persist()
    return HttpResponse.json({ data: toDeadline(user, row) })
  })),

  // The answer to the deadlines suggested after a judgment. An empty list means none of them applies.
  http.post(url('/cases/:id/judgments/:judgmentId/deadlines'), (info) =>
    withCase('cases.manage', async ({ row, user, request }) => {
      if (!can(user, 'deadlines.manage')) return forbidden(request)
      const level = row.levels.find((l) => l.judgment?.id === info.params.judgmentId)
      if (!level?.judgment) return notFound(request)
      if (level.judgment.reviewed) {
        return fail(409, translate(request, { en: 'These suggestions have already been reviewed.', ar: 'روجعت هذه الاقتراحات من قبل.' }))
      }
      const { rule_ids } = await readBody(request)
      const wanted = Array.isArray(rule_ids) ? rule_ids.map(String) : []
      const added = suggestDeadlines(level.court_id, 'judgment_issued', level.judgment.issued_on)
        .filter((s) => wanted.includes(s.rule.id))
        .map((s) => addDeadline(user, row, fromSuggestion(s, row.consultant_id)))
      level.judgment.reviewed = true
      if (added.length === 0) logCase(user, row, 'Suggested deadlines reviewed, none applies', 'روجعت المواعيد المقترحة ولا ينطبق أي منها')
      persist()
      return HttpResponse.json({ data: added.map((d) => toDeadlineListItem(user, d)) }, { status: 201 })
    })(info),
  ),

  http.get(url('/deadline-rules'), guarded('deadline_rules.manage', () => {
    const order = ['current', 'future', 'ended']
    return HttpResponse.json({ data: db.deadlineRules.map(toRule).toSorted((a, b) => order.indexOf(a.state) - order.indexOf(b.state)) })
  })),

  http.post(url('/deadline-rules'), guarded('deadline_rules.manage', async ({ request }) => {
    const { values, errors } = readRule(await readBody(request))
    if (Object.keys(errors).length > 0) return invalid(request, errors)
    const row: DbDeadlineRule = { id: nextId('RULE', db.deadlineRules), ...values }
    db.deadlineRules.push(row)
    persist()
    return HttpResponse.json({ data: toRule(row) }, { status: 201 })
  })),

  http.put(url('/deadline-rules/:id'), guarded('deadline_rules.manage', async ({ request, params }) => {
    const row = db.deadlineRules.find((r) => r.id === params.id)
    if (!row) return notFound(request)
    const { values, errors } = readRule(await readBody(request), row)
    if (Object.keys(errors).length > 0) return invalid(request, errors)
    Object.assign(row, values)
    persist()
    return HttpResponse.json({ data: toRule(row) })
  })),
]
