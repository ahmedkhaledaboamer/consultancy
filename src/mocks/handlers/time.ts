import { http, HttpResponse } from 'msw'
import { TIME_STATUSES, type WeekView } from '@/features/time/types'
import type { LocalizedText } from '@/lib/types'
import { canSeeMatter, matterRef, person, typed } from '../access'
import { db, persist } from '../db'
import { addDays, nowIso, today } from '../db/clock'
import { sum, toMoney } from '../db/money'
import type { DbUser } from '../db/types'
import type { DbTimeEntry, DbTimer } from '../db/types-work'
import { fail, forbidden, guarded, INVALID, invalid, notFound, paginate, readBody, REQUIRED, text, translate, url } from '../http'
import { nextId } from '../ids'
import { parseDuration, toDuration } from '../lines'
import { notify } from '../notify'
import { canSeeTask } from '../tasks'
import { normalize } from '../text'
import { canSeeEntry, isOpenEntry, isUnbilled, rateFor, stopTimer, taskRef, timeTotals, toTimeEntry, toTimer } from '../time'
import { reasonError } from './clients'

type Errors = Record<string, LocalizedText>
type Body = Record<string, unknown>
const DATE = /^\d{4}-\d{2}-\d{2}$/

const LOCKED: LocalizedText = {
  en: 'Only draft and rejected entries can be changed. Submitted, approved and billed time is locked.',
  ar: 'يمكن تعديل المسودات والسجلات المرفوضة فقط. الوقت المقدَّم والمعتمد والمفوتر مقفل.',
}

/** What a timer and an entry have in common. */
function readWork(user: DbUser, body: Body) {
  const errors: Errors = {}
  const matter = db.matters.find((m) => m.id === body.matter_id && canSeeMatter(user, m))
  if (!matter) errors.matter_id = REQUIRED
  else if (matter.status !== 'active' && matter.status !== 'on_hold') {
    errors.matter_id = { en: 'Time can only be recorded on an open matter.', ar: 'لا يمكن تسجيل الوقت إلا على ملف مفتوح.' }
  }
  const task = text(body.task_id) ? db.tasks.find((row) => row.id === body.task_id && canSeeTask(user, row)) : null
  if (task === undefined || (task && task.matter_id !== matter?.id)) errors.task_id = INVALID
  return { errors, matter, task_id: task?.id ?? null, description: text(body.description), billable: Boolean(body.billable) }
}

function readEntry(user: DbUser, body: Body) {
  const work = readWork(user, body)
  const minutes = parseDuration(body.duration)
  const date = text(body.date)
  if (!work.description) work.errors.description = REQUIRED
  if (!minutes) work.errors.duration = { en: 'Enter a duration such as 1:30, up to 24 hours.', ar: 'أدخل مدة مثل 1:30، بحد أقصى 24 ساعة.' }
  if (!DATE.test(date)) work.errors.date = REQUIRED
  else if (date > today()) work.errors.date = { en: 'Time cannot be recorded in the future.', ar: 'لا يمكن تسجيل وقت في المستقبل.' }
  return { ...work, minutes: minutes ?? 0, date }
}

function withEntry(handler: (info: { entry: DbTimeEntry; user: DbUser; request: Request }) => Response | Promise<Response>) {
  return guarded('time.record', ({ request, params, user }) => {
    const entry = db.timeEntries.find((e) => e.id === params.id)
    if (!entry) return notFound(request)
    if (entry.lawyer_id !== user.id) return forbidden(request)
    if (!isOpenEntry(entry)) return fail(409, translate(request, LOCKED))
    return handler({ entry, user, request })
  })
}

const running = (user: DbUser): DbTimer | undefined => db.timers.find((timer) => timer.user_id === user.id)

function weekOf(user: DbUser, requested: string): WeekView {
  const date = DATE.test(requested) ? requested : today()
  // The week starts on Monday, like the working week in the UAE.
  const start = addDays(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7))
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i))
  const entries = db.timeEntries.filter((e) => e.lawyer_id === user.id && days.includes(e.worked_on))
  const total = (rows: DbTimeEntry[]) => toDuration(sum(rows.map((e) => e.minutes)))
  const keys = [...new Set(entries.map((e) => `${e.matter_id}|${e.task_id ?? ''}`))].toSorted()
  return {
    start,
    previous: addDays(start, -7),
    next: addDays(start, 7),
    days: days.map((day) => ({ date: day, is_today: day === today(), total: total(entries.filter((e) => e.worked_on === day)) })),
    rows: keys.map((key) => {
      const own = entries.filter((e) => `${e.matter_id}|${e.task_id ?? ''}` === key)
      return {
        key,
        matter: matterRef(user, own[0]!.matter_id),
        task: taskRef(user, own[0]!.task_id),
        total: total(own),
        cells: days.map((day) => {
          const cell = own.filter((e) => e.worked_on === day)
          return { date: day, duration: cell.length > 0 ? total(cell) : null, entries: cell.map((e) => toTimeEntry(user, e)) }
        }),
      }
    }),
    total: total(entries),
    billable: total(entries.filter((e) => e.billable)),
    draft_ids: entries.filter(isOpenEntry).map((e) => e.id),
  }
}

const idsOf = async (request: Request): Promise<string[]> => {
  const { ids } = await readBody(request)
  return Array.isArray(ids) ? ids.map(String) : []
}

export const timeHandlers = [
  http.get(url('/timer'), guarded('time.record', ({ user }) => {
    const timer = running(user)
    return HttpResponse.json({ data: timer ? toTimer(user, timer) : null })
  })),

  // One timer per person. Without `replace` the answer is 409, so the UI can ask first.
  http.post(url('/timer'), guarded('time.record', async ({ request, user }) => {
    const body = await readBody(request)
    const { errors, matter, ...work } = readWork(user, body)
    if (Object.keys(errors).length > 0 || !matter) return invalid(request, errors)
    const current = running(user)
    if (current && body.replace !== true) {
      return fail(409, translate(request, { en: 'A timer is already running.', ar: 'يوجد مؤقت قيد التشغيل بالفعل.' }))
    }
    if (current) stopTimer(current)
    const timer: DbTimer = {
      id: `TMR-${Date.now()}`, user_id: user.id, matter_id: matter.id, task_id: work.task_id, description: typed(work.description),
      billable: work.billable, started_at: nowIso(),
    }
    db.timers.push(timer)
    persist()
    return HttpResponse.json({ data: toTimer(user, timer) }, { status: 201 })
  })),

  http.post(url('/timer/stop'), guarded('time.record', ({ request, user }) => {
    const timer = running(user)
    if (!timer) return notFound(request)
    const entry = stopTimer(timer)
    persist()
    return HttpResponse.json({ data: toTimeEntry(user, entry) }, { status: 201 })
  })),

  http.delete(url('/timer'), guarded('time.record', ({ user }) => {
    db.timers = db.timers.filter((timer) => timer.user_id !== user.id)
    persist()
    return new HttpResponse(null, { status: 204 })
  })),

  http.get(url('/time-entries/week'), guarded('time.record', ({ request, user }) =>
    HttpResponse.json({ data: weekOf(user, new URL(request.url).searchParams.get('date') ?? '') }),
  )),

  http.get(url('/time-entries/rate'), guarded('time.record', ({ request, user }) => {
    const matter = db.matters.find((m) => m.id === new URL(request.url).searchParams.get('matter') && canSeeMatter(user, m))
    if (!matter) return notFound(request)
    const { rate, source } = rateFor(matter, user.id)
    return HttpResponse.json({ data: { rate: toMoney(rate), source } })
  })),

  http.get(url('/time-entries/people'), guarded('time.view_all', () =>
    HttpResponse.json({ data: [...new Set(db.timeEntries.map((e) => e.lawyer_id))].toSorted().map(person) }),
  )),

  http.get(url('/time-entries'), guarded('time.view', ({ request, user }) => {
    const params = new URL(request.url).searchParams
    const search = normalize(params.get('search')?.trim() ?? '')
    const is = (name: string, value: string) => !params.get(name) || params.get(name) === value
    const status = params.get('status')
    const rows = db.timeEntries.filter((e) => canSeeEntry(user, e) &&
      is('matter', e.matter_id) && is('user', e.lawyer_id) && is('billable', e.billable ? '1' : '0') &&
      (!status || (status === 'unbilled' ? isUnbilled(e) : e.status === status)) &&
      (!params.get('from') || e.worked_on >= params.get('from')!) && (!params.get('to') || e.worked_on <= params.get('to')!) &&
      (!search || (() => {
        const row = toTimeEntry(user, e)
        return normalize([row.id, row.matter.id, row.matter.title?.en, row.matter.title?.ar, row.description?.en, row.description?.ar].join(' ')).includes(search)
      })()))
    // Nobody may use a filter to find out which entries belong to a hidden matter.
    const asked = db.matters.find((m) => m.id === params.get('matter'))
    if (asked && !canSeeMatter(user, asked)) return forbidden(request)
    const page = paginate(request, rows.map((e) => toTimeEntry(user, e)), {
      date: (e) => e.date,
      user: (e) => translate(request, e.user.name),
      status: (e) => TIME_STATUSES.indexOf(e.status),
      duration: (e) => parseDuration(e.duration) ?? 0,
    }, '-date')
    return HttpResponse.json({ ...page, meta: { ...page.meta, totals: timeTotals(rows) } })
  })),

  http.post(url('/time-entries'), guarded('time.record', async ({ request, user }) => {
    const { errors, matter, ...values } = readEntry(user, await readBody(request))
    if (Object.keys(errors).length > 0 || !matter) return invalid(request, errors)
    const entry: DbTimeEntry = {
      id: nextId('TIME-', db.timeEntries), matter_id: matter.id, lawyer_id: user.id, task_id: values.task_id, worked_on: values.date,
      minutes: values.minutes, hourly_rate: rateFor(matter, user.id).rate, description: typed(values.description), billable: values.billable,
      status: 'draft', rejection: null,
    }
    db.timeEntries.push(entry)
    persist()
    return HttpResponse.json({ data: toTimeEntry(user, entry) }, { status: 201 })
  })),

  http.put(url('/time-entries/:id'), withEntry(async ({ entry, user, request }) => {
    const { errors, matter, ...values } = readEntry(user, await readBody(request))
    if (Object.keys(errors).length > 0 || !matter) return invalid(request, errors)
    const { description } = entry
    Object.assign(entry, {
      matter_id: matter.id, task_id: values.task_id, worked_on: values.date, minutes: values.minutes, billable: values.billable,
      hourly_rate: rateFor(matter, user.id).rate,
      description: [description.en, description.ar].includes(values.description) ? description : typed(values.description),
      status: 'draft', rejection: null,
    })
    persist()
    return HttpResponse.json({ data: toTimeEntry(user, entry) })
  })),

  http.delete(url('/time-entries/:id'), withEntry(({ entry }) => {
    db.timeEntries = db.timeEntries.filter((e) => e !== entry)
    persist()
    return new HttpResponse(null, { status: 204 })
  })),

  http.post(url('/time-entries/submit'), guarded('time.record', async ({ request, user }) => {
    const ids = await idsOf(request)
    const entries = db.timeEntries.filter((e) => ids.includes(e.id))
    if (entries.length === 0 || entries.length !== ids.length || entries.some((e) => e.lawyer_id !== user.id)) return notFound(request)
    if (entries.some((e) => !isOpenEntry(e))) return fail(409, translate(request, LOCKED))
    if (entries.some((e) => !e.description.en && !e.description.ar)) {
      return invalid(request, { ids: { en: 'Describe the work on every entry before submitting it.', ar: 'اكتب وصف العمل في كل سجل قبل تقديمه.' } })
    }
    for (const entry of entries) Object.assign(entry, { status: 'submitted', rejection: null })
    notify(
      { permission: 'time.approve', url: '/timesheets?tab=approvals', except: user.id },
      { en: 'Time waiting for approval', ar: 'سجلات وقت بانتظار الاعتماد' },
      { en: `${user.name.en} submitted time`, ar: `قُدّمت سجلات وقت من ${user.name.ar}` },
    )
    persist()
    return HttpResponse.json({ data: { count: entries.length } })
  })),

  http.post(url('/time-entries/approve'), guarded('time.approve', async ({ request, user }) => {
    const ids = await idsOf(request)
    const entries = db.timeEntries.filter((e) => ids.includes(e.id))
    if (entries.length === 0 || entries.length !== ids.length) return notFound(request)
    if (entries.some((e) => e.lawyer_id === user.id)) {
      return fail(403, translate(request, { en: 'You cannot approve your own time.', ar: 'لا يمكنك اعتماد وقتك بنفسك.' }))
    }
    if (entries.some((e) => e.status !== 'submitted')) return fail(409, translate(request, NOT_SUBMITTED))
    for (const entry of entries) entry.status = 'approved'
    persist()
    return HttpResponse.json({ data: { count: entries.length } })
  })),

  http.post(url('/time-entries/:id/reject'), guarded('time.approve', async ({ request, params, user }) => {
    const entry = db.timeEntries.find((e) => e.id === params.id)
    if (!entry) return notFound(request)
    if (entry.lawyer_id === user.id) return forbidden(request)
    const { reason } = await readBody(request)
    const errors = reasonError(reason)
    if (errors) return invalid(request, errors)
    if (entry.status !== 'submitted') return fail(409, translate(request, NOT_SUBMITTED))
    entry.status = 'rejected'
    entry.rejection = { reason: typed(reason), by: user.id, at: nowIso() }
    notify(
      { permission: 'time.view', user_id: entry.lawyer_id, url: `/timesheets?tab=entries&status=rejected` },
      { en: 'Time entry rejected', ar: 'رُفض سجل وقت' },
      typed(reason),
    )
    persist()
    return HttpResponse.json({ data: toTimeEntry(user, entry) })
  })),
]

const NOT_SUBMITTED: LocalizedText = {
  en: 'Only submitted time can be approved or rejected.',
  ar: 'يمكن اعتماد أو رفض الوقت المقدَّم فقط.',
}
