import { http, HttpResponse } from 'msw'
import {
  CASE_LEVELS, CASE_STATUSES, CLIENT_ROLES, JUDGMENT_OUTCOMES, type CaseMatterOption, type CaseStatus,
} from '@/features/cases/types'
import type { LocalizedText } from '@/lib/types'
import { canSeeMatter, matterTitle, person, typed, worksOn } from '../access'
import { toActivity } from '../activity'
import { db, persist } from '../db'
import { today } from '../db/clock'
import { findCourt, isOption } from '../db/court-lists'
import type { DbCase, DbCaseLevel, DbJudgment } from '../db/litigation-types'
import { parseHundredths } from '../db/money'
import type { DbMatter, DbUser } from '../db/types'
import {
  can, fail, forbidden, guarded, INVALID, invalid, isOneOf, notFound, paginate, readBody, REQUIRED, text, translate, url,
} from '../http'
import {
  allowedCaseStatuses, canRecordJudgment, canSeeCase, caseNumber, currentLevel, isReadOnly, licenceProblem, logCase,
  nextId, nextLevels, syncMatter, toAgreement, toCase, toCaseListItem, toJudgment, visibleCases,
} from '../litigation'
import { addCaseFile, caseFiles, findFile, readUpload } from '../litigation-links'
import { normalize } from '../text'
import { isLawyer, reasonError } from './clients'

type Errors = Record<string, LocalizedText>
type Body = Record<string, unknown>

const DATE = /^\d{4}-\d{2}-\d{2}$/
const ltr = (value: string) => `\u2066${value}\u2069`

const STATUS_NAMES: Record<CaseStatus, LocalizedText> = {
  preparing: { en: 'Preparing', ar: 'قيد الإعداد' },
  filed: { en: 'Filed', ar: 'مقيّدة' },
  ongoing: { en: 'Ongoing', ar: 'متداولة' },
  reserved: { en: 'Reserved for judgment', ar: 'محجوزة للحكم' },
  judged: { en: 'Judged', ar: 'صدر فيها حكم' },
  closed: { en: 'Closed', ar: 'مغلقة' },
}

const NO_ADVOCATE: LocalizedText = {
  en: 'Only a licensed advocate can plead before the courts. Assign one before filing the case.',
  ar: 'لا يترافع أمام المحاكم إلا محامٍ مرخّص. كلّف محاميًا قبل قيد القضية.',
}

/** Loads the case, or answers 404, or 403 without a word about it. */
export function withCase(
  permission: 'cases.view' | 'cases.manage',
  handler: (info: { row: DbCase; user: DbUser; request: Request }) => Response | Promise<Response>,
) {
  return guarded(permission, ({ request, params, user }) => {
    const row = db.cases.find((c) => c.id === params.id)
    if (!row) return notFound(request)
    if (!canSeeCase(user, row)) return forbidden(request)
    if (permission === 'cases.manage' && isReadOnly(row)) {
      return fail(409, translate(request, { en: 'A closed case cannot be changed.', ar: 'لا يمكن تعديل قضية مغلقة.' }))
    }
    return handler({ row, user, request })
  })
}

/** Matters that can take a new case: open ones the user works on. */
const eligible = (user: DbUser, matter: DbMatter) =>
  ['active', 'on_hold'].includes(matter.status) && canSeeMatter(user, matter) && (user.role !== 'consultant' || worksOn(user, matter))

function levelErrors(body: Body, level: unknown): Errors {
  const court = findCourt(body.court_id)
  if (!court) return { court_id: REQUIRED }
  if (!isOneOf(CASE_LEVELS, level)) return { level: REQUIRED }
  if (!court.levels.includes(level)) {
    return { court_id: { en: 'This court does not hear cases at that level.', ar: 'هذه المحكمة لا تنظر القضايا في هذه الدرجة.' } }
  }
  if (text(body.circuit_id) && !court.circuits.some((c) => c.id === body.circuit_id)) return { circuit_id: INVALID }
  return {}
}

/** The court gives the number, so it may be missing until the case is filed. */
function numberErrors(body: Body, required: boolean, row?: DbCase): Errors {
  const [number, year] = [text(body.number), text(body.year)]
  if (!number && !year && !required) return {}
  const errors: Errors = {}
  if (!/^\d{1,8}$/.test(number)) errors.number = number ? INVALID : REQUIRED
  if (!/^20\d{2}$/.test(year)) errors.year = year ? INVALID : REQUIRED
  const court = row ? currentLevel(row).court_id : body.court_id
  const taken = db.cases.some((c) =>
    c.levels.some((l) => l.number === number && l.year === year && l.court_id === court && !(c === row && l === currentLevel(c))),
  )
  if (!errors.number && taken) errors.number = { en: 'Another case at this court already has this number.', ar: 'توجد قضية أخرى بهذا الرقم في المحكمة نفسها.' }
  return errors
}

function readCase(body: Body, matter: DbMatter, user: DbUser, row?: DbCase) {
  const errors: Errors = {}
  if (!isOption('case_types', body.type_id)) errors.type_id = REQUIRED
  if (!isOneOf(CLIENT_ROLES, body.client_role)) errors.client_role = REQUIRED
  const claim = text(body.claim_amount)
  const claim_amount = claim ? parseHundredths(claim) : null
  if (claim && !claim_amount) errors.claim_amount = INVALID
  const opponents = new Set(db.parties.filter((p) => p.matter_id === matter.id && p.role === 'opponent').map((p) => p.id))
  const opponent_ids = (Array.isArray(body.opponent_ids) ? body.opponent_ids.map(String) : []).filter((id) => opponents.has(id))
  if (opponents.size === 0) {
    errors.opponent_ids = { en: 'Add the opponent on the matter first.', ar: 'أضف الخصم إلى الملف أولًا.' }
  } else if (opponent_ids.length === 0) {
    errors.opponent_ids = { en: 'Choose at least one opponent.', ar: 'اختر خصمًا واحدًا على الأقل.' }
  }
  const consultant = db.users.find((u) => u.id === body.consultant_id && isLawyer(u))
  if (!consultant) errors.consultant_id = REQUIRED
  else if (!canSeeMatter(consultant, matter)) {
    errors.consultant_id = {
      en: 'This matter is confidential and this person is not on its team.', ar: 'هذا الملف سري وهذا الشخص ليس ضمن فريقه.',
    }
  } else if (row && row.consultant_id !== consultant.id && !can(user, 'cases.reassign')) {
    errors.consultant_id = { en: 'Only a partner can reassign a case.', ar: 'لا يعيد إسناد القضية إلا الشريك.' }
  }
  return {
    errors,
    values: {
      type_id: text(body.type_id),
      client_role: body.client_role as DbCase['client_role'],
      claim_amount,
      opponent_ids,
      opposing_counsel: text(body.opposing_counsel),
      consultant_id: text(body.consultant_id),
    },
  }
}

/** The advocate of a request, with the reason they cannot be assigned, if any. */
function readAdvocate(id: unknown): { id: string | null; error?: LocalizedText } {
  if (!text(id)) return { id: null }
  const advocate = db.advocates.find((a) => a.id === id)
  if (!advocate) return { id: null, error: INVALID }
  const problem = licenceProblem(advocate)
  return problem ? { id: null, error: problem } : { id: advocate.id }
}

export const caseHandlers = [
  http.get(url('/cases'), guarded('cases.view', ({ request, user }) => {
    const params = new URL(request.url).searchParams
    const search = normalize(params.get('search')?.trim() ?? '')
    const is = (name: string, value: string | null) => !params.get(name) || params.get(name) === value
    const rows = visibleCases(user)
      .filter((c) => {
        const current = currentLevel(c)
        return (
          is('court', current.court_id) && is('level', current.level) && is('status', current.status) &&
          is('advocate', c.advocate_id) && is('consultant', c.consultant_id) && is('matter', c.matter_id)
        )
      })
      .filter((c) => {
        const matter = db.matters.find((m) => m.id === c.matter_id)!
        const client = db.clients.find((row) => row.id === matter.client_id)!.name
        const title = matterTitle(matter)
        const names = db.parties.filter((p) => c.opponent_ids.includes(p.id)).flatMap((p) => [p.name.en, p.name.ar])
        return normalize([c.id, ...c.levels.map(caseNumber), matter.id, title.en, title.ar, client.en, client.ar, ...names].join(' ')).includes(search)
      })
      .map((c) => toCaseListItem(user, c))
    return HttpResponse.json(paginate(request, rows, {
      case_number: (c) => (c.case_number ? c.case_number.split('/').toReversed().join('/') : ''),
      client: (c) => translate(request, c.client.name),
      status: (c) => CASE_STATUSES.indexOf(c.status),
      // Cases without a hearing go last.
      next_hearing_at: (c) => c.next_hearing_at ?? '9999',
      id: (c) => c.id,
    }, 'next_hearing_at'))
  })),

  http.get(url('/cases/matters'), guarded('cases.manage', ({ user }) =>
    HttpResponse.json({
      data: db.matters.filter((m) => eligible(user, m)).map((m): CaseMatterOption => ({
        id: m.id,
        title: matterTitle(m),
        client: db.clients.find((c) => c.id === m.client_id)!.name,
        lead_id: m.lawyer_id,
        opponents: db.parties.filter((p) => p.matter_id === m.id && p.role === 'opponent').map(({ id, name }) => ({ id, name })),
      })),
    }),
  )),

  http.post(url('/cases'), guarded('cases.manage', async ({ request, user }) => {
    const body = await readBody(request)
    const matter = db.matters.find((m) => m.id === body.matter_id)
    if (!matter || !eligible(user, matter)) {
      return invalid(request, { matter_id: matter && canSeeMatter(user, matter)
        ? { en: 'A case can only be added to an active matter that you work on.', ar: 'لا تُضاف القضية إلا إلى ملف نشط تعمل عليه.' }
        : REQUIRED })
    }
    const { values, errors } = readCase(body, matter, user)
    Object.assign(errors, levelErrors(body, body.level), numberErrors(body, false))
    const advocate = readAdvocate(body.advocate_id)
    if (advocate.error) errors.advocate_id = advocate.error
    if (Object.keys(errors).length > 0) return invalid(request, errors)
    const row: DbCase = {
      id: nextId('CASE', db.cases),
      matter_id: matter.id,
      ...values,
      advocate_id: advocate.id,
      levels: [{
        level: body.level as DbCaseLevel['level'],
        number: text(body.number),
        year: text(body.year),
        court_id: text(body.court_id),
        circuit_id: text(body.circuit_id) || null,
        status: 'preparing',
        filed_on: null,
        judgment: null,
      }],
    }
    db.cases.push(row)
    syncMatter(row)
    logCase(user, row, 'Case added', 'أُضيفت القضية')
    persist()
    return HttpResponse.json({ data: toCase(user, row) }, { status: 201 })
  })),

  http.get(url('/cases/:id'), withCase('cases.view', ({ row, user }) => HttpResponse.json({ data: toCase(user, row) }))),

  http.patch(url('/cases/:id'), withCase('cases.manage', async ({ row, user, request }) => {
    const body = await readBody(request)
    const matter = db.matters.find((m) => m.id === row.matter_id)!
    const current = currentLevel(row)
    const { values, errors } = readCase(body, matter, user, row)
    Object.assign(errors, levelErrors(body, current.level), numberErrors(body, current.status !== 'preparing', row))
    if (Object.keys(errors).length > 0) return invalid(request, errors)
    const reassigned = values.consultant_id !== row.consultant_id
    Object.assign(row, values)
    Object.assign(current, {
      number: text(body.number), year: text(body.year), court_id: text(body.court_id), circuit_id: text(body.circuit_id) || null,
    })
    syncMatter(row)
    if (reassigned) {
      const { name } = person(row.consultant_id)
      logCase(user, row, `Case reassigned to ${name.en}`, `أُعيد إسناد القضية إلى ${name.ar}`)
    } else logCase(user, row, 'Case details updated', 'حُدِّثت بيانات القضية')
    persist()
    return HttpResponse.json({ data: toCase(user, row) })
  })),

  http.put(url('/cases/:id/advocate'), withCase('cases.manage', async ({ row, user, request }) => {
    if (row.advocate_id && !can(user, 'cases.reassign')) return forbidden(request)
    const { advocate_id } = await readBody(request)
    const advocate = readAdvocate(advocate_id)
    if (!advocate.id) return invalid(request, { advocate_id: advocate.error ?? REQUIRED })
    if (advocate.id !== row.advocate_id) {
      const before = row.advocate_id
      row.advocate_id = advocate.id
      // Hearings still to come follow the case. The past keeps the advocate who attended.
      for (const hearing of db.hearings) {
        if (hearing.case_id === row.id && hearing.advocate_id === before && Date.parse(hearing.starts_at) > Date.now()) hearing.advocate_id = advocate.id
      }
      const { name } = db.advocates.find((a) => a.id === advocate.id)!
      logCase(user, row, `Advocate assigned: ${name.en}`, `كُلّف المحامي: ${name.ar}`)
    }
    persist()
    return HttpResponse.json({ data: toCase(user, row) })
  })),

  http.post(url('/cases/:id/status'), withCase('cases.manage', async ({ row, user, request }) => {
    const body = await readBody(request)
    const { status } = body
    const current = currentLevel(row)
    if (!isOneOf(CASE_STATUSES, status) || !allowedCaseStatuses(user, row).includes(status)) {
      const to = isOneOf(CASE_STATUSES, status) ? STATUS_NAMES[status] : INVALID
      return invalid(request, {
        status: {
          en: `A case cannot move from ${STATUS_NAMES[current.status].en} to ${to.en}.`,
          ar: `لا يمكن نقل القضية من «${STATUS_NAMES[current.status].ar}» إلى «${to.ar}».`,
        },
      })
    }
    if (status === 'filed') {
      const errors = numberErrors(body, true, row)
      const filed_on = text(body.filed_on)
      if (!DATE.test(filed_on)) errors.filed_on = REQUIRED
      else if (filed_on > today()) errors.filed_on = { en: 'The filing date cannot be in the future.', ar: 'لا يمكن أن يكون تاريخ القيد في المستقبل.' }
      const advocate = db.advocates.find((a) => a.id === row.advocate_id)
      const problem = advocate ? licenceProblem(advocate) : NO_ADVOCATE
      if (problem) errors.advocate_id = problem
      if (Object.keys(errors).length > 0) return invalid(request, errors)
      Object.assign(current, { number: text(body.number), year: text(body.year), filed_on })
      syncMatter(row)
    }
    if (status === 'closed') {
      const error = reasonError(body.note)
      if (error) return invalid(request, { note: error.reason! })
      logCase(user, row, `Case closed: ${text(body.note)}`, `أُغلقت القضية: ${text(body.note)}`)
    } else {
      logCase(user, row, `Case status changed to ${STATUS_NAMES[status].en}`, `تغيّرت حالة القضية إلى ${STATUS_NAMES[status].ar}`)
    }
    current.status = status
    persist()
    return HttpResponse.json({ data: toCase(user, row) })
  })),

  // The next level of the same dispute, with its own number, court and status.
  http.post(url('/cases/:id/levels'), withCase('cases.manage', async ({ row, user, request }) => {
    const body = await readBody(request)
    if (!nextLevels(user, row).some((level) => level === body.level)) {
      return invalid(request, { level: { en: 'This level cannot follow the current one yet.', ar: 'لا يمكن الانتقال إلى هذه الدرجة الآن.' } })
    }
    const errors = levelErrors(body, body.level)
    if (Object.keys(errors).length > 0) return invalid(request, errors)
    row.levels.push({
      level: body.level as DbCaseLevel['level'],
      number: '',
      year: '',
      court_id: text(body.court_id),
      circuit_id: text(body.circuit_id) || null,
      status: 'preparing',
      filed_on: null,
      judgment: null,
    })
    syncMatter(row)
    logCase(user, row, 'Next court level added', 'أُضيفت درجة التقاضي التالية')
    persist()
    return HttpResponse.json({ data: toCase(user, row) }, { status: 201 })
  })),

  http.get(url('/cases/:id/judgments'), withCase('cases.view', ({ row, user }) =>
    HttpResponse.json({ data: row.levels.flatMap((l) => (l.judgment ? [toJudgment(user, row, l, l.judgment)] : [])).toReversed() }),
  )),

  http.post(url('/cases/:id/judgments'), withCase('cases.manage', async ({ row, user, request }) => {
    const body = await readBody(request)
    const current = currentLevel(row)
    if (!canRecordJudgment(user, row)) {
      return fail(409, translate(request, {
        en: 'A judgment can only be recorded once the case is filed, and only once for each level.',
        ar: 'لا يُسجَّل الحكم إلا بعد قيد القضية، ومرة واحدة لكل درجة.',
      }))
    }
    const errors: Errors = {}
    const issued_on = text(body.issued_on)
    if (!DATE.test(issued_on)) errors.issued_on = REQUIRED
    else if (issued_on > today() || issued_on < (current.filed_on ?? '')) {
      errors.issued_on = {
        en: 'The judgment date must be between the filing date and today.', ar: 'يجب أن يكون تاريخ الحكم بين تاريخ القيد واليوم.',
      }
    }
    if (!text(body.summary)) errors.summary = REQUIRED
    if (!isOneOf(JUDGMENT_OUTCOMES, body.outcome)) errors.outcome = REQUIRED
    const amount = text(body.amount_awarded)
    if (amount && !parseHundredths(amount)) errors.amount_awarded = INVALID
    const { upload, error } = readUpload(user, body.document)
    if (error) errors.document = error
    if (Object.keys(errors).length > 0) return invalid(request, errors)
    const judgment: DbJudgment = {
      id: nextId('JDG', db.cases.flatMap((c) => c.levels.flatMap((l) => l.judgment ?? []))),
      issued_on,
      summary: typed(body.summary),
      outcome: body.outcome as DbJudgment['outcome'],
      amount_awarded: amount ? parseHundredths(amount) : null,
      document_id: upload && addCaseFile(user, row, upload, 'judgment'),
      recorded_by: user.id,
      reviewed: false,
    }
    current.judgment = judgment
    current.status = 'judged'
    const number = caseNumber(current)
    logCase(user, row, `Judgment recorded in case ${number}`, `سُجّل الحكم في القضية ${ltr(number ?? '')}`)
    persist()
    return HttpResponse.json({ data: toJudgment(user, row, current, judgment) }, { status: 201 })
  })),

  http.get(url('/cases/:id/agreements'), withCase('cases.view', ({ row, user }) =>
    HttpResponse.json({ data: db.agreements.filter((a) => a.case_id === row.id).map((a) => toAgreement(user, a)) }),
  )),

  http.get(url('/cases/:id/documents'), withCase('cases.view', ({ row, user }) => HttpResponse.json({ data: caseFiles(user, row) }))),

  http.post(url('/cases/:id/documents'), withCase('cases.manage', async ({ row, user, request }) => {
    const { upload, error } = readUpload(user, (await readBody(request)).file)
    if (!upload) return invalid(request, { file: error ?? REQUIRED })
    const id = addCaseFile(user, row, upload, 'case')
    persist()
    return HttpResponse.json({ data: findFile(user, id) }, { status: 201 })
  })),

  http.get(url('/cases/:id/activity'), withCase('cases.view', ({ row }) =>
    HttpResponse.json({ data: toActivity(db.activities.filter((a) => a.case_id === row.id)) }),
  )),
]
