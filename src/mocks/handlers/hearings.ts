import { http, HttpResponse } from 'msw'
import { DURATIONS, HEARING_RESULTS, type HearingFilters } from '@/features/hearings/types'
import type { LocalizedText } from '@/lib/types'
import { canSeeMatter, typed } from '../access'
import { db, persist } from '../db'
import { nowIso } from '../db/clock'
import { findCourt, isOption } from '../db/court-lists'
import type { DbCase, DbHearing } from '../db/litigation-types'
import type { DbUser } from '../db/types'
import {
  fail, forbidden, guarded, INVALID, invalid, isOneOf, notFound, readBody, REQUIRED, text, translate, url,
} from '../http'
import {
  canSeeCase, caseOf, currentLevel, findClashes, hearingState, isReadOnly, licenceProblem, logCase, matterOf, nextId,
  toHearing, toHearingListItem, visibleHearings,
} from '../litigation'
import { canBeAssigned, createTask } from '../tasks'
import { isLawyer } from './clients'

type Errors = Record<string, LocalizedText>
type Body = Record<string, unknown>

const DATE = /^\d{4}-\d{2}-\d{2}$/
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/

function withHearing(
  permission: 'cases.view' | 'cases.manage',
  handler: (info: { hearing: DbHearing; row: DbCase; user: DbUser; request: Request; params: Record<string, unknown> }) => Response | Promise<Response>,
) {
  return guarded(permission, ({ request, params, user }) => {
    const hearing = db.hearings.find((h) => h.id === params.id)
    if (!hearing) return notFound(request)
    const row = caseOf(hearing)
    if (!canSeeCase(user, row)) return forbidden(request)
    if (permission === 'cases.manage' && isReadOnly(row)) {
      return fail(409, translate(request, { en: 'A closed case cannot be changed.', ar: 'لا يمكن تعديل قضية مغلقة.' }))
    }
    return handler({ hearing, row, user, request, params })
  })
}

/** What people type is Dubai time, so the offset is fixed. Dubai has no daylight saving. */
const startsAt = (date: unknown, time: unknown) => `${text(date)}T${text(time)}:00+04:00`

const CLASH: LocalizedText = {
  en: 'Someone is already busy at this time. Confirm to save anyway.', ar: 'أحد الحضور مشغول في هذا الوقت. أكّد للحفظ رغم ذلك.',
}
const needsConfirmation = (request: Request) => fail(409, translate(request, CLASH))

function readHearing(body: Body, row: DbCase, hearing?: DbHearing) {
  const errors: Errors = {}
  if (!DATE.test(text(body.date))) errors.date = REQUIRED
  if (!TIME.test(text(body.time))) errors.time = REQUIRED
  const duration_minutes = Number(body.duration_minutes)
  if (!DURATIONS.some((minutes) => minutes === duration_minutes)) errors.duration_minutes = INVALID
  if (!isOption('hearing_types', body.type_id)) errors.type_id = REQUIRED
  if (!findCourt(body.court_id)) errors.court_id = REQUIRED
  const [room, video_link] = [text(body.room), text(body.video_link)]
  if (!room && !video_link) errors.room = { en: 'Enter a room or a video link.', ar: 'أدخل رقم القاعة أو رابط الاتصال المرئي.' }
  if (video_link && !/^https:\/\/\S+$/.test(video_link)) {
    errors.video_link = { en: 'The link must start with https://.', ar: 'يجب أن يبدأ الرابط بـ \u2066https://\u2069.' }
  }
  const advocate = db.advocates.find((a) => a.id === body.advocate_id)
  if (!advocate) errors.advocate_id = REQUIRED
  // The advocate already on the case or the hearing stays, with a warning. Nobody new comes in without a licence.
  else if (![row.advocate_id, hearing?.advocate_id].includes(advocate.id)) {
    const problem = licenceProblem(advocate)
    if (problem) errors.advocate_id = problem
  }
  const staff = new Set(db.users.filter((u) => isLawyer(u) && canSeeMatter(u, matterOf(row))).map((u) => u.id))
  const attendee_ids = (Array.isArray(body.attendee_ids) ? body.attendee_ids.map(String) : [])
  if (attendee_ids.some((id) => !staff.has(id))) {
    errors.attendee_ids = { en: 'This matter is confidential and one of these people is not on its team.', ar: 'هذا الملف سري وأحد هؤلاء ليس ضمن فريقه.' }
  }
  return {
    errors,
    values: {
      starts_at: startsAt(body.date, body.time),
      duration_minutes,
      type_id: text(body.type_id),
      court_id: text(body.court_id),
      room,
      video_link,
      advocate_id: advocate?.id ?? null,
      attendee_ids,
      // Unchanged text keeps its translation.
      notes: hearing && [hearing.notes.en, hearing.notes.ar].includes(text(body.notes)) ? hearing.notes : typed(body.notes),
      required_documents: (Array.isArray(body.required_documents) ? (body.required_documents as Body[]) : [])
        .filter((d) => text(d.name))
        .map((d) => ({ name: text(d.name), ready: Boolean(d.ready) })),
    },
  }
}

const describe = (hearing: DbHearing) => hearing.starts_at.slice(0, 16).replace('T', ' ')

export const hearingHandlers = [
  // The calendar asks for a range of dates, so there are no pages.
  http.get(url('/hearings'), guarded('cases.view', ({ request, user }) => {
    const params = new URL(request.url).searchParams
    const filter = (name: keyof HearingFilters) => params.get(name)
    const rows = visibleHearings(user)
      .filter((h) => !filter('from') || h.starts_at.slice(0, 10) >= filter('from')!)
      .filter((h) => !filter('to') || h.starts_at.slice(0, 10) <= filter('to')!)
      .filter((h) => !filter('advocate') || h.advocate_id === filter('advocate'))
      .filter((h) => !filter('court') || h.court_id === filter('court'))
      .filter((h) => !filter('case') || h.case_id === filter('case'))
      .filter((h) => !filter('matter') || caseOf(h).matter_id === filter('matter'))
      .filter((h) => !filter('state') || hearingState(h) === filter('state'))
      .filter((h) => {
        const consultant = filter('consultant')
        return !consultant || caseOf(h).consultant_id === consultant || h.attendee_ids.includes(consultant)
      })
      .toSorted((a, b) => a.starts_at.localeCompare(b.starts_at) || a.id.localeCompare(b.id))
    return HttpResponse.json({ data: rows.map((h) => toHearingListItem(user, h)) })
  })),

  http.post(url('/hearings/clashes'), guarded('cases.manage', async ({ request, user }) => {
    const body = await readBody(request)
    const row = db.cases.find((c) => c.id === body.case_id)
    if (!row || !canSeeCase(user, row) || !DATE.test(text(body.date)) || !TIME.test(text(body.time))) return HttpResponse.json({ data: [] })
    const slot = {
      case_id: row.id,
      starts_at: startsAt(body.date, body.time),
      duration_minutes: Number(body.duration_minutes) || 60,
      // A next hearing takes the advocate of the case, so the form need not know them.
      advocate_id: text(body.advocate_id) || row.advocate_id,
      attendee_ids: Array.isArray(body.attendee_ids) ? body.attendee_ids.map(String) : [],
    }
    return HttpResponse.json({ data: findClashes(user, slot, text(body.hearing_id)) })
  })),

  http.post(url('/hearings'), guarded('cases.manage', async ({ request, user }) => {
    const body = await readBody(request)
    const row = db.cases.find((c) => c.id === body.case_id)
    if (!row || !canSeeCase(user, row)) return invalid(request, { case_id: REQUIRED })
    const { values, errors } = readHearing(body, row)
    if (isReadOnly(row) || ['preparing', 'judged'].includes(currentLevel(row).status)) {
      errors.case_id = {
        en: 'Hearings can only be added while a case is filed, ongoing or reserved for judgment.',
        ar: 'لا تُضاف الجلسات إلا إذا كانت القضية مقيّدة أو متداولة أو محجوزة للحكم.',
      }
    }
    if (Object.keys(errors).length > 0) return invalid(request, errors)
    if (body.confirm_clash !== true && findClashes(user, { ...values, case_id: row.id }).length > 0) return needsConfirmation(request)
    const hearing: DbHearing = {
      ...values, id: nextId('HRG', db.hearings), case_id: row.id, level: currentLevel(row).level,
      outcome: null, actions: [], previous_id: null,
    }
    db.hearings.push(hearing)
    logCase(user, row, `Hearing scheduled for ${describe(hearing)}`, `حُددت جلسة في \u2066${describe(hearing)}\u2069`)
    persist()
    return HttpResponse.json({ data: toHearing(user, hearing) }, { status: 201 })
  })),

  http.get(url('/hearings/:id'), withHearing('cases.view', ({ hearing, user }) => HttpResponse.json({ data: toHearing(user, hearing) }))),

  http.put(url('/hearings/:id'), withHearing('cases.manage', async ({ hearing, row, user, request }) => {
    if (hearing.outcome) {
      return fail(409, translate(request, { en: 'A hearing with an outcome cannot be changed.', ar: 'لا يمكن تعديل جلسة سُجلت نتيجتها.' }))
    }
    const body = await readBody(request)
    const { values, errors } = readHearing(body, row, hearing)
    if (Object.keys(errors).length > 0) return invalid(request, errors)
    if (body.confirm_clash !== true && findClashes(user, { ...values, case_id: row.id }, hearing.id).length > 0) return needsConfirmation(request)
    const moved = values.starts_at !== hearing.starts_at
    Object.assign(hearing, values)
    if (moved) logCase(user, row, `Hearing moved to ${describe(hearing)}`, `نُقلت الجلسة إلى \u2066${describe(hearing)}\u2069`)
    else logCase(user, row, 'Hearing details updated', 'حُدِّثت بيانات الجلسة')
    persist()
    return HttpResponse.json({ data: toHearing(user, hearing) })
  })),

  http.post(url('/hearings/:id/outcome'), withHearing('cases.manage', async ({ hearing, row, user, request }) => {
    if (hearing.outcome) {
      return fail(409, translate(request, { en: 'The outcome of this hearing is already recorded.', ar: 'سُجلت نتيجة هذه الجلسة من قبل.' }))
    }
    if (Date.parse(hearing.starts_at) > Date.now()) {
      return fail(409, translate(request, { en: 'Record the outcome after the hearing has started.', ar: 'سجّل النتيجة بعد بدء الجلسة.' }))
    }
    const body = await readBody(request)
    const errors: Errors = {}
    if (!isOneOf(HEARING_RESULTS, body.result)) errors.result = REQUIRED
    if (!text(body.decision)) errors.decision = REQUIRED
    const actions = Array.isArray(body.actions) ? (body.actions as Body[]) : []
    const team = new Set(db.users.filter((u) => isLawyer(u) && canSeeMatter(u, matterOf(row))).map((u) => u.id))
    actions.forEach((action, i) => {
      if (!text(action.title)) errors[`actions.${i}.title`] = REQUIRED
      if (!team.has(text(action.assignee_id))) errors[`actions.${i}.assignee_id`] = text(action.assignee_id) ? INVALID : REQUIRED
      if (!DATE.test(text(action.due_on))) errors[`actions.${i}.due_on`] = REQUIRED
    })
    const wantsNext = body.result !== 'judgment' && Boolean(body.result === 'adjourned' || text(body.next_date) || text(body.next_time))
    if (wantsNext) {
      if (!DATE.test(text(body.next_date))) errors.next_date = REQUIRED
      if (!TIME.test(text(body.next_time))) errors.next_time = REQUIRED
      if (!errors.next_date && !errors.next_time && startsAt(body.next_date, body.next_time) <= hearing.starts_at) {
        errors.next_date = { en: 'The next hearing must be after this one.', ar: 'يجب أن تكون الجلسة التالية بعد هذه الجلسة.' }
      }
      if (text(body.next_type_id) && !isOption('hearing_types', body.next_type_id)) errors.next_type_id = INVALID
    }
    if (Object.keys(errors).length > 0) return invalid(request, errors)

    const next: DbHearing | null = wantsNext
      ? {
          ...hearing,
          id: nextId('HRG', db.hearings),
          starts_at: startsAt(body.next_date, body.next_time),
          type_id: text(body.next_type_id) || hearing.type_id,
          // If the case has a new advocate since, they take over.
          advocate_id: row.advocate_id ?? hearing.advocate_id,
          attendee_ids: [...hearing.attendee_ids],
          notes: { en: '', ar: '' },
          required_documents: hearing.required_documents.map((d) => ({ ...d })),
          outcome: null,
          actions: [],
          previous_id: hearing.id,
        }
      : null
    if (next && body.confirm_clash !== true && findClashes(user, next, hearing.id).length > 0) return needsConfirmation(request)

    const lastAction = db.hearings.reduce((n, h) => n + h.actions.length, 0)
    hearing.outcome = {
      result: body.result as (typeof HEARING_RESULTS)[number], decision: typed(body.decision), recorded_by: user.id, recorded_at: nowIso(),
    }
    hearing.actions = actions.map((action, i) => ({
      id: `ACN-${String(lastAction + i + 1).padStart(3, '0')}`,
      title: typed(action.title),
      assignee_id: text(action.assignee_id),
      due_on: text(action.due_on),
      task_id: null,
    }))
    if (next) {
      db.hearings.push(next)
      logCase(user, row, `Next hearing on ${describe(next)}`, `الجلسة التالية في \u2066${describe(next)}\u2069`)
    }
    // The case follows what happened in court.
    const current = currentLevel(row)
    if (hearing.level === current.level) {
      if (body.result === 'reserved' && ['filed', 'ongoing'].includes(current.status)) current.status = 'reserved'
      else if (['heard', 'adjourned'].includes(text(body.result)) && ['filed', 'reserved'].includes(current.status)) current.status = 'ongoing'
    }
    logCase(user, row, 'Hearing outcome recorded', 'سُجلت نتيجة الجلسة')
    persist()
    return HttpResponse.json({ data: toHearing(user, hearing) })
  })),

  http.post(url('/hearings/:id/actions/:actionId/task'), withHearing('cases.manage', ({ hearing, row, user, request, params }) => {
    const action = hearing.actions.find((a) => a.id === params.actionId)
    if (!action) return notFound(request)
    if (action.task_id) {
      return fail(409, translate(request, { en: 'This action already has a task.', ar: 'أُنشئت مهمة لهذا الإجراء من قبل.' }))
    }
    if (!canBeAssigned(action.assignee_id, row.matter_id)) {
      return fail(409, translate(request, {
        en: 'The person this action is for can no longer be given tasks on this matter.',
        ar: 'لم يعد ممكنًا إسناد مهام في هذا الملف إلى الشخص المكلّف بهذا الإجراء.',
      }))
    }
    action.task_id = createTask(user, {
      title: action.title, matter_id: row.matter_id, case_id: row.id, assignee_id: action.assignee_id, due_on: action.due_on,
      origin: { type: 'hearing', id: hearing.id },
    }).id
    persist()
    return HttpResponse.json({ data: toHearing(user, hearing) }, { status: 201 })
  })),
]
