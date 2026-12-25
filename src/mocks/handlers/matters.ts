import { http, HttpResponse } from 'msw'
import { fieldOptions, TYPE_FIELDS, type DetailField, type OptionField } from '@/features/matters/fields'
import {
  CLOSING_ITEMS, FEE_TYPES, MATTER_STATUSES, MATTER_TYPES, PARTY_RELATIONS, PARTY_ROLES,
  type BoardColumn, type MatterStatus,
} from '@/features/matters/types'
import type { LocalizedText } from '@/lib/types'
import { canSeeMatter, matterTitle, typed } from '../access'
import { record, toActivity } from '../activity'
import { db, persist } from '../db'
import { nowIso, today } from '../db/clock'
import { parseHundredths } from '../db/money'
import type { DbFee, DbMatter, DbParty, DbUser } from '../db/types'
import {
  fail, forbidden, guarded, INVALID, invalid, isOneOf, notFound, paginate, readBody, REQUIRED, text, translate, url,
} from '../http'
import { activationOf, allowedStatuses, clientOf, toMatter, toMatterListItem } from '../matters'
import { caseDetailErrors } from '../litigation'
import { normalize } from '../text'
import { isLawyer, reasonError } from './clients'

type Errors = Record<string, LocalizedText>
type Body = Record<string, unknown>

const STATUS_NAMES: Record<MatterStatus, LocalizedText> = {
  draft: { en: 'Draft', ar: 'مسودة' },
  conflict_review: { en: 'Conflict review', ar: 'مراجعة التعارض' },
  active: { en: 'Active', ar: 'نشط' },
  on_hold: { en: 'On hold', ar: 'معلّق' },
  closed: { en: 'Closed', ar: 'مغلق' },
}

/** Loads the matter, or answers 404, or 403 without a word about a confidential matter. */
function withMatter(
  permission: 'matters.view' | 'matters.manage',
  handler: (info: { matter: DbMatter; user: DbUser; request: Request; params: Record<string, unknown> }) => Response | Promise<Response>,
) {
  return guarded(permission, ({ request, params, user }) => {
    const matter = db.matters.find((m) => m.id === params.id)
    if (!matter) return notFound(request)
    if (!canSeeMatter(user, matter)) return forbidden(request)
    if (permission === 'matters.manage' && matter.status === 'closed') {
      return fail(409, translate(request, { en: 'A closed matter cannot be changed.', ar: 'لا يمكن تعديل ملف مغلق.' }))
    }
    return handler({ matter, user, request, params })
  })
}

function filteredMatters(request: Request, user: DbUser) {
  const params = new URL(request.url).searchParams
  const search = normalize(params.get('search')?.trim() ?? '')
  const is = (name: string, value: string | null) => !params.get(name) || params.get(name) === value
  return db.matters.filter((m) => {
    if (!canSeeMatter(user, m)) return false
    const client = clientOf(m).name
    const title = matterTitle(m)
    return (
      is('type', m.type) && is('lead', m.lawyer_id) && is('client', m.client_id) &&
      normalize([m.id, title.en, title.ar, client.en, client.ar].join(' ')).includes(search)
    )
  })
}

function readFee(value: unknown): { fee?: DbFee; errors: Errors } {
  const body = (value ?? {}) as Body
  const errors: Errors = {}
  const amount = (field: string, optional = false) => {
    if (optional && !text(body[field])) return 0
    const parsed = parseHundredths(body[field])
    if (!parsed) errors[field] = INVALID
    return parsed ?? 0
  }
  if (!isOneOf(FEE_TYPES, body.type)) return { errors: { type: REQUIRED } }
  let fee: DbFee
  if (body.type === 'hourly') fee = { type: 'hourly', hourly_rate: amount('hourly_rate'), cap: amount('cap', true) || null }
  else if (body.type === 'fixed') fee = { type: 'fixed', amount: amount('amount') }
  else if (body.type === 'retainer') {
    const hours = Number(body.hours_included)
    if (!Number.isInteger(hours) || hours < 1) errors.hours_included = INVALID
    fee = { type: 'retainer', monthly_amount: amount('monthly_amount'), hours_included: hours }
  } else {
    const rows = Array.isArray(body.milestones) ? (body.milestones as Body[]) : []
    const milestones = rows.map((m) => ({ title: typed(m.title), amount: parseHundredths(m.amount) ?? 0 }))
    if (milestones.length === 0 || milestones.some((m) => !m.title.en || !m.amount)) errors.milestones = INVALID
    fee = { type: 'milestone', milestones }
  }
  return { fee, errors }
}

function readTypeDetails(type: NonNullable<DbMatter['type']>, value: unknown): { details: DbMatter['details']; errors: Errors } {
  const body = (value ?? {}) as Body
  const details: Partial<Record<DetailField, string>> = {}
  const errors: Errors = {}
  for (const { name, kind, required } of TYPE_FIELDS[type]) {
    const entry = text(body[name])
    if (!entry) {
      if (required) errors[`details.${name}`] = REQUIRED
      continue
    }
    const valid =
      kind === 'option' ? isOneOf(fieldOptions(name as OptionField), entry)
      : kind === 'money' ? Boolean(parseHundredths(entry))
      : kind === 'date' ? /^\d{4}-\d{2}-\d{2}$/.test(entry)
      : true
    if (valid) details[name] = entry
    else errors[`details.${name}`] = INVALID
  }
  return { details, errors }
}

/** Applies the parts of the matter that the request contains. Nothing changes when any part is invalid. */
function applyChanges(matter: DbMatter, body: Body): Errors {
  const changes: Partial<DbMatter> = {}
  const errors: Errors = {}
  if ('client_id' in body) {
    const client = db.clients.find((c) => c.id === body.client_id)
    if (!client) errors.client_id = REQUIRED
    else if (client.archived) {
      errors.client_id = { en: 'This client is archived. Restore the client first.', ar: 'هذا العميل مؤرشف. استعده أولًا.' }
    } else if (matter.status !== 'draft' && client.id !== matter.client_id) {
      errors.client_id = { en: 'The client can only be changed while the matter is a draft.', ar: 'لا يمكن تغيير العميل إلا إذا كان الملف مسودة.' }
    } else changes.client_id = client.id
  }
  if ('type' in body) {
    if (!isOneOf(MATTER_TYPES, body.type)) errors.type = REQUIRED
    else {
      const read = readTypeDetails(body.type, body.details)
      Object.assign(errors, read.errors, caseDetailErrors(matter, read.details))
      changes.type = body.type
      changes.details = read.details
    }
    changes.title = { en: text(body.title_en), ar: text(body.title_ar) }
    if (!changes.title.en && !changes.title.ar) errors.title_en = REQUIRED
    const description = text(body.description)
    // Unchanged text keeps its translation.
    if (![matter.description.en, matter.description.ar].includes(description)) changes.description = typed(description)
  }
  if ('lead_id' in body) {
    const lawyers = new Set(db.users.filter(isLawyer).map((u) => u.id))
    if (!lawyers.has(text(body.lead_id))) errors.lead_id = REQUIRED
    const team = Array.isArray(body.team_ids) ? body.team_ids.map(String) : []
    changes.lawyer_id = text(body.lead_id)
    changes.team_ids = team.filter((id) => lawyers.has(id) && id !== body.lead_id)
    changes.confidential = Boolean(body.confidential)
  }
  if ('fee' in body) {
    const { fee, errors: feeErrors } = readFee(body.fee)
    Object.assign(errors, feeErrors)
    changes.fee = fee ?? null
  }
  // "Save draft" may leave a step half done. What is there must still be correct.
  if (body.draft === true && matter.status === 'draft' && !('fee' in body)) {
    for (const [field, error] of Object.entries(errors)) if (error === REQUIRED) delete errors[field]
  }
  if (Object.keys(errors).length === 0) Object.assign(matter, changes)
  return errors
}

function readParty(body: Body): { party: Omit<DbParty, 'id' | 'matter_id'>; errors: Errors } {
  const errors: Errors = {}
  if (!isOneOf(PARTY_ROLES, body.role)) errors.role = REQUIRED
  if (body.role === 'related_party' && !isOneOf(PARTY_RELATIONS, body.relation)) errors.relation = REQUIRED
  if (!isOneOf(['individual', 'company'], body.type)) errors.type = REQUIRED
  if (!text(body.name_en) && !text(body.name_ar)) errors.name_en = REQUIRED
  return {
    errors,
    party: {
      role: body.role as DbParty['role'],
      relation: body.role === 'related_party' ? (body.relation as DbParty['relation']) : null,
      type: body.type as DbParty['type'],
      name: { en: text(body.name_en), ar: text(body.name_ar) },
      identifier: text(body.identifier),
      phone: text(body.phone),
      email: text(body.email),
    },
  }
}

const log = (user: DbUser, matter: DbMatter, en: string, ar: string) =>
  record(user, { client_id: matter.client_id, matter_id: matter.id }, en, ar)

export const matterHandlers = [
  http.get(url('/matters'), guarded('matters.view', ({ request, user }) => {
    const status = new URL(request.url).searchParams.get('status')
    const rows = filteredMatters(request, user)
      .filter((m) => !status || m.status === status)
      .map((m) => toMatterListItem(user, m))
    return HttpResponse.json(paginate(request, rows, {
      id: (m) => m.id,
      title: (m) => translate(request, m.title),
      client: (m) => translate(request, m.client.name),
      opened_on: (m) => m.opened_on,
      status: (m) => MATTER_STATUSES.indexOf(m.status),
    }, '-opened_on'))
  })),

  http.get(url('/matters/board'), guarded('matters.view', ({ request, user }) => {
    const rows = filteredMatters(request, user).toSorted((a, b) => b.opened_on.localeCompare(a.opened_on))
    const data = MATTER_STATUSES.map((status): BoardColumn => {
      const column = rows.filter((m) => m.status === status)
      return { status, total: column.length, matters: column.slice(0, 50).map((m) => toMatterListItem(user, m)) }
    })
    return HttpResponse.json({ data })
  })),

  http.post(url('/matters'), guarded('matters.manage', async ({ request, user }) => {
    const body = await readBody(request)
    const matter: DbMatter = {
      id: `MAT-${today().slice(0, 4)}-${String(db.matters.length + 1).padStart(3, '0')}`,
      client_id: '',
      lawyer_id: isLawyer(user) ? user.id : (db.clients.find((c) => c.id === body.client_id)?.consultant_id ?? user.id),
      team_ids: [],
      created_by: user.id,
      title: { en: '', ar: '' },
      description: { en: '', ar: '' },
      type: null,
      details: {},
      status: 'draft',
      confidential: false,
      opened_on: today(),
      fee: null,
      closed: null,
    }
    const errors = applyChanges(matter, { client_id: body.client_id })
    if (Object.keys(errors).length > 0) return invalid(request, errors)
    db.matters.push(matter)
    log(user, matter, `Draft matter ${matter.id} created`, `أُنشئت مسودة الملف ${matter.id}`)
    persist()
    return HttpResponse.json({ data: toMatter(user, matter) }, { status: 201 })
  })),

  http.get(url('/matters/:id'), withMatter('matters.view', ({ matter, user }) =>
    HttpResponse.json({ data: toMatter(user, matter) }),
  )),

  http.patch(url('/matters/:id'), withMatter('matters.manage', async ({ matter, user, request }) => {
    const before = JSON.stringify(matter)
    const errors = applyChanges(matter, await readBody(request))
    if (Object.keys(errors).length > 0) return invalid(request, errors)
    if (JSON.stringify(matter) !== before) log(user, matter, 'Matter details updated', 'حُدِّثت بيانات الملف')
    persist()
    return HttpResponse.json({ data: toMatter(user, matter) })
  })),

  http.post(url('/matters/:id/status'), withMatter('matters.manage', async ({ matter, user, request }) => {
    const { status, checklist, note } = await readBody(request)
    if (!isOneOf(MATTER_STATUSES, status) || !allowedStatuses(user, matter).includes(status)) {
      const name = isOneOf(MATTER_STATUSES, status) ? STATUS_NAMES[status] : INVALID
      return invalid(request, {
        status: {
          en: `A matter cannot move from ${STATUS_NAMES[matter.status].en} to ${name.en}.`,
          ar: `لا يمكن نقل الملف من «${STATUS_NAMES[matter.status].ar}» إلى «${name.ar}».`,
        },
      })
    }
    if (status === 'active' || (status === 'conflict_review' && matter.status === 'draft')) {
      const unmet = activationOf(matter).filter((r) => !r.met && (status === 'active' || r.key === 'setup'))
      if (unmet.length > 0) return invalid(request, Object.fromEntries(unmet.map((r) => [r.key, r.message])))
    }
    if (status === 'closed') {
      const done = Array.isArray(checklist) ? checklist : []
      if (!CLOSING_ITEMS.every((item) => done.includes(item))) {
        return invalid(request, {
          checklist: { en: 'Confirm every item before closing the matter.', ar: 'أكّد جميع البنود قبل إغلاق الملف.' },
        })
      }
      const error = reasonError(note)
      if (error) return invalid(request, { note: error.reason! })
      matter.closed = { note: typed(note), by: user.id, at: nowIso() }
      log(user, matter, 'Matter closed', 'أُغلق الملف')
    } else {
      log(user, matter, `Status changed to ${STATUS_NAMES[status].en}`, `تغيّرت الحالة إلى ${STATUS_NAMES[status].ar}`)
    }
    matter.status = status
    persist()
    return HttpResponse.json({ data: toMatter(user, matter) })
  })),

  http.post(url('/matters/:id/parties'), withMatter('matters.manage', async ({ matter, user, request }) => {
    const { party, errors } = readParty(await readBody(request))
    if (Object.keys(errors).length > 0) return invalid(request, errors)
    const last = Math.max(...db.parties.map((p) => Number(p.id.slice(4))))
    const row: DbParty = { ...party, id: `PTY-${String(last + 1).padStart(3, '0')}`, matter_id: matter.id }
    db.parties.push(row)
    log(user, matter, `Party added: ${row.name.en || row.name.ar}`, `أُضيف طرف: ${row.name.ar || row.name.en}`)
    persist()
    return HttpResponse.json({ data: toMatter(user, matter) }, { status: 201 })
  })),

  http.put(url('/matters/:id/parties/:partyId'), withMatter('matters.manage', async ({ matter, user, request, params }) => {
    const row = db.parties.find((p) => p.id === params.partyId && p.matter_id === matter.id)
    if (!row) return notFound(request)
    const { party, errors } = readParty(await readBody(request))
    if (Object.keys(errors).length > 0) return invalid(request, errors)
    Object.assign(row, party)
    log(user, matter, `Party updated: ${row.name.en || row.name.ar}`, `حُدِّثت بيانات طرف: ${row.name.ar || row.name.en}`)
    persist()
    return HttpResponse.json({ data: toMatter(user, matter) })
  })),

  http.delete(url('/matters/:id/parties/:partyId'), withMatter('matters.manage', ({ matter, user, request, params }) => {
    const index = db.parties.findIndex((p) => p.id === params.partyId && p.matter_id === matter.id)
    if (index < 0) return notFound(request)
    const [row] = db.parties.splice(index, 1)
    log(user, matter, `Party removed: ${row!.name.en || row!.name.ar}`, `حُذف طرف: ${row!.name.ar || row!.name.en}`)
    persist()
    return new HttpResponse(null, { status: 204 })
  })),

  http.get(url('/matters/:id/activity'), withMatter('matters.view', ({ matter }) =>
    HttpResponse.json({ data: toActivity(db.activities.filter((a) => a.matter_id === matter.id)) }),
  )),
]
