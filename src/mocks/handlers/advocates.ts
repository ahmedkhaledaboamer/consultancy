import { http, HttpResponse } from 'msw'
import {
  FEE_BASES, LANGUAGES, LICENCE_STATES, PAYMENT_METHODS, type Advocate, type AdvocateListItem,
} from '@/features/advocates/types'
import { CASE_LEVELS } from '@/features/cases/types'
import type { LocalizedText } from '@/lib/types'
import { typed } from '../access'
import { db, persist } from '../db'
import { today } from '../db/clock'
import { courtName, courtOptions, findCourt, isOption, option } from '../db/court-lists'
import type { DbAdvocate, DbAgreement } from '../db/litigation-types'
import { parseHundredths, toMoney } from '../db/money'
import type { DbUser } from '../db/types'
import {
  fail, can, forbidden, guarded, INVALID, invalid, isOneOf, notFound, paginate, readBody, REQUIRED, text, translate, url,
} from '../http'
import {
  agreedAmount, advocateRef, canSeeCase, caseOf, feeTotals, licenceOf, logCase, nextId, paidAmount, toAgreement,
  toCaseListItem, visibleCases,
} from '../litigation'
import { readFile } from '../files'
import { financial } from '../idempotency'
import { addAdvocateFile, addCaseFile, advocateFiles, readUpload } from '../litigation-links'
import { CLOSED_PERIOD, isClosed } from '../periods'
import { normalize } from '../text'
import { FILE_GONE } from '../uploads'

type Errors = Record<string, LocalizedText>

const DATE = /^\d{4}-\d{2}-\d{2}$/
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE = /^\+?[\d\s()-]{7,20}$/

/** The accountant pays advocates and sees nothing else about them. */
const seesProfile = (user: DbUser) => can(user, 'cases.view')

const agreementsFor = (user: DbUser, advocateId: string) =>
  db.agreements.filter((row) => row.advocate_id === advocateId && (can(user, 'advocates.pay') || canSeeCase(user, caseOf(row))))

function toListItem(user: DbUser, row: DbAdvocate): AdvocateListItem {
  const full = seesProfile(user)
  return {
    id: row.id,
    name: row.name,
    firm: row.firm,
    licence: full ? licenceOf(row) : null,
    courts: full ? row.court_ids.map((id) => courtName(id).name) : null,
    case_count: full ? visibleCases(user).filter((c) => c.advocate_id === row.id).length : null,
    fees: can(user, 'advocates.pay') ? feeTotals(agreementsFor(user, row.id)) : null,
  }
}

const toAdvocate = (user: DbUser, row: DbAdvocate): Advocate => ({
  ...toListItem(user, row),
  profile: seesProfile(user)
    ? {
        licence_number: row.licence_number,
        authority: option('licence_authorities', row.authority_id),
        court_ids: row.court_ids,
        languages: row.languages,
        phone: row.phone,
        email: row.email,
        address: row.address,
      }
    : null,
})

function readAdvocate(body: Record<string, unknown>, id?: string): { values: Omit<DbAdvocate, 'id'>; errors: Errors } {
  const errors: Errors = {}
  for (const field of ['name_en', 'name_ar', 'firm_en', 'firm_ar', 'licence_number', 'phone', 'email', 'address']) {
    if (!text(body[field])) errors[field] = REQUIRED
  }
  const check = (field: string, valid: boolean) => {
    if (!errors[field] && !valid) errors[field] = INVALID
  }
  const court_ids = Array.isArray(body.court_ids) ? body.court_ids.map(String) : []
  const languages = Array.isArray(body.languages) ? body.languages.filter((l) => isOneOf(LANGUAGES, l)) : []
  check('authority_id', isOption('licence_authorities', body.authority_id))
  check('licence_expires_on', DATE.test(text(body.licence_expires_on)))
  check('phone', PHONE.test(text(body.phone)))
  check('email', EMAIL.test(text(body.email)))
  if (court_ids.length === 0) errors.court_ids = REQUIRED
  else check('court_ids', court_ids.every(findCourt))
  if (languages.length === 0) errors.languages = REQUIRED
  if (db.advocates.some((row) => row.id !== id && row.licence_number === text(body.licence_number) && row.authority_id === body.authority_id)) {
    errors.licence_number = { en: 'Another advocate already has this licence number.', ar: 'رقم الترخيص هذا مسجل لمحامٍ آخر.' }
  }
  return {
    errors,
    values: {
      name: { en: text(body.name_en), ar: text(body.name_ar) },
      firm: { en: text(body.firm_en), ar: text(body.firm_ar) },
      licence_number: text(body.licence_number),
      authority_id: text(body.authority_id),
      licence_expires_on: text(body.licence_expires_on),
      court_ids,
      languages,
      phone: text(body.phone),
      email: text(body.email),
      address: typed(body.address),
    },
  }
}

const findAdvocate = (id: unknown) => db.advocates.find((row) => row.id === id)

export const advocateHandlers = [
  http.get(url('/court-options'), guarded(null, ({ request, user }) =>
    can(user, 'advocates.view') ? HttpResponse.json({ data: courtOptions }) : forbidden(request),
  )),

  http.get(url('/advocates'), guarded('advocates.view', ({ request, user }) => {
    const params = new URL(request.url).searchParams
    const search = normalize(params.get('search')?.trim() ?? '')
    const licence = params.get('licence')
    const court = params.get('court')
    const full = seesProfile(user)
    const rows = db.advocates
      .filter((a) => normalize([a.name.en, a.name.ar, a.firm.en, a.firm.ar, full ? a.licence_number : ''].join(' ')).includes(search))
      .filter((a) => !full || !isOneOf(LICENCE_STATES, licence) || licenceOf(a).state === licence)
      .filter((a) => !full || !court || a.court_ids.includes(court))
      .map((a) => toListItem(user, a))
    return HttpResponse.json(paginate(request, rows, {
      name: (a) => translate(request, a.name),
      firm: (a) => translate(request, a.firm),
      ...(full && { licence: (a: AdvocateListItem) => a.licence!.expires_on }),
      ...(can(user, 'advocates.pay') && { outstanding: (a: AdvocateListItem) => parseHundredths(a.fees!.outstanding) ?? 0 }),
    }, 'name'))
  })),

  // For the choice of an advocate. Expired licences stay in the list, marked, so nobody wonders where a name went.
  http.get(url('/advocates/options'), guarded('cases.view', () =>
    HttpResponse.json({ data: db.advocates.map((a) => advocateRef(a.id)) }),
  )),

  http.post(url('/advocates'), guarded('advocates.manage', async ({ request, user }) => {
    const { values, errors } = readAdvocate(await readBody(request))
    if (Object.keys(errors).length > 0) return invalid(request, errors)
    const row: DbAdvocate = { id: nextId('ADV', db.advocates), ...values }
    db.advocates.push(row)
    persist()
    return HttpResponse.json({ data: toAdvocate(user, row) }, { status: 201 })
  })),

  http.get(url('/advocates/:id'), guarded('advocates.view', ({ request, params, user }) => {
    const row = findAdvocate(params.id)
    return row ? HttpResponse.json({ data: toAdvocate(user, row) }) : notFound(request)
  })),

  http.put(url('/advocates/:id'), guarded('advocates.manage', async ({ request, params, user }) => {
    const row = findAdvocate(params.id)
    if (!row) return notFound(request)
    const { values, errors } = readAdvocate(await readBody(request), row.id)
    if (Object.keys(errors).length > 0) return invalid(request, errors)
    // An unchanged address keeps its translation.
    if ([row.address.en, row.address.ar].includes(values.address.en)) values.address = row.address
    Object.assign(row, values)
    persist()
    return HttpResponse.json({ data: toAdvocate(user, row) })
  })),

  http.get(url('/advocates/:id/cases'), guarded('cases.view', ({ params, user }) =>
    HttpResponse.json({ data: visibleCases(user).filter((c) => c.advocate_id === params.id).map((c) => toCaseListItem(user, c)) }),
  )),

  http.get(url('/advocates/:id/agreements'), guarded('advocates.view', ({ params, user }) =>
    HttpResponse.json({ data: agreementsFor(user, String(params.id)).map((row) => toAgreement(user, row)) }),
  )),

  http.post(url('/advocates/:id/agreements'), guarded('advocates.manage', async ({ request, params, user }) => {
    const advocate = findAdvocate(params.id)
    if (!advocate) return notFound(request)
    const body = await readBody(request)
    const errors: Errors = {}
    const row = db.cases.find((c) => c.id === body.case_id)
    if (!row || !canSeeCase(user, row)) errors.case_id = REQUIRED
    else if (row.advocate_id !== advocate.id) {
      errors.case_id = { en: 'This advocate is not assigned to that case.', ar: 'هذا المحامي غير مكلّف بهذه القضية.' }
    } else if (db.agreements.some((a) => a.case_id === row.id && a.advocate_id === advocate.id)) {
      errors.case_id = { en: 'There is already an agreement with this advocate for that case.', ar: 'توجد اتفاقية مع هذا المحامي لهذه القضية.' }
    }
    if (!isOneOf(FEE_BASES, body.basis)) errors.basis = REQUIRED
    const rate = parseHundredths(body.rate)
    const stages = (Array.isArray(body.stages) ? (body.stages as Record<string, unknown>[]) : []).map((stage) => ({
      level: stage.level, amount: parseHundredths(stage.amount),
    }))
    if (body.basis === 'per_stage') {
      const levels = new Set(stages.map((stage) => stage.level))
      if (stages.length === 0 || levels.size !== stages.length || stages.some((s) => !s.amount || !isOneOf(CASE_LEVELS, s.level))) {
        errors.stages = { en: 'Give every stage its own level and an amount.', ar: 'حدد لكل مرحلة درجة مختلفة ومبلغًا.' }
      }
    } else if (!rate) errors.rate = INVALID
    if (!DATE.test(text(body.signed_on)) || text(body.signed_on) > today()) errors.signed_on = INVALID
    const { upload, error } = readUpload(user, body.document)
    if (error) errors.document = error
    if (Object.keys(errors).length > 0) return invalid(request, errors)
    const agreement: DbAgreement = {
      id: nextId('AFA', db.agreements),
      advocate_id: advocate.id,
      case_id: row!.id,
      basis: body.basis as DbAgreement['basis'],
      rate: body.basis === 'per_stage' ? 0 : rate!,
      stages: body.basis === 'per_stage' ? (stages as DbAgreement['stages']) : [],
      signed_on: text(body.signed_on),
      document_id: upload && addCaseFile(user, row!, upload, 'agreement'),
      payments: [],
    }
    db.agreements.push(agreement)
    logCase(user, row!, `Fee agreement added for ${advocate.name.en}`, `أُضيفت اتفاقية أتعاب مع ${advocate.name.ar}`)
    persist()
    return HttpResponse.json({ data: toAgreement(user, agreement) }, { status: 201 })
  })),

  http.post(url('/advocate-agreements/:id/payments'), financial('advocates.pay', async ({ request, params, user }) => {
    const agreement = db.agreements.find((row) => row.id === params.id)
    if (!agreement) return notFound(request)
    const body = await readBody(request)
    const errors: Errors = {}
    const amount = parseHundredths(body.amount)
    const outstanding = agreedAmount(agreement) - paidAmount(agreement)
    if (!amount) errors.amount = INVALID
    else if (amount > outstanding) {
      errors.amount = {
        en: `This is more than the outstanding AED ${toMoney(outstanding)}.`,
        ar: `يتجاوز هذا المبلغ المتبقي وهو \u2066${toMoney(outstanding)}\u2069 درهم.`,
      }
    }
    if (!DATE.test(text(body.paid_on)) || text(body.paid_on) > today()) errors.paid_on = INVALID
    else if (isClosed(text(body.paid_on))) errors.paid_on = CLOSED_PERIOD
    if (!isOneOf(PAYMENT_METHODS, body.method)) errors.method = REQUIRED
    if (!text(body.reference)) errors.reference = REQUIRED
    else if (agreement.payments.some((p) => p.reference === text(body.reference))) {
      errors.reference = { en: 'A payment with this reference is already recorded.', ar: 'سُجلت دفعة بهذا المرجع من قبل.' }
    }
    if (Object.keys(errors).length > 0) return invalid(request, errors)
    agreement.payments.push({
      id: nextId('APY', db.agreements.flatMap((a) => a.payments)),
      amount: amount!,
      paid_on: text(body.paid_on),
      method: body.method as DbAgreement['payments'][number]['method'],
      reference: text(body.reference),
      recorded_by: user.id,
    })
    logCase(user, caseOf(agreement), 'Advocate payment recorded', 'سُجلت دفعة للمحامي')
    persist()
    return HttpResponse.json({ data: toAgreement(user, agreement) }, { status: 201 })
  })),

  http.get(url('/advocates/:id/documents'), guarded('cases.view', ({ params, user }) =>
    HttpResponse.json({
      data: advocateFiles(user, String(params.id), (caseId) => canSeeCase(user, db.cases.find((c) => c.id === caseId)!)),
    }),
  )),

  http.post(url('/advocates/:id/documents'), guarded('advocates.manage', async ({ request, params, user }) => {
    const advocate = findAdvocate(params.id)
    if (!advocate) return notFound(request)
    const { upload, error } = readUpload(user, (await readBody(request)).file)
    if (!upload) return invalid(request, { file: error ?? REQUIRED })
    const data = addAdvocateFile(user, advocate.id, upload)
    persist()
    return HttpResponse.json({ data }, { status: 201 })
  })),

  http.get(url('/advocates/:id/documents/:file/file'), guarded('cases.view', async ({ request, params }) => {
    const row = db.advocateFiles.find((f) => f.id === params.file && f.advocate_id === params.id)
    if (!row) return notFound(request)
    const file = await readFile(row.key)
    if (!file) return fail(410, translate(request, FILE_GONE))
    return new HttpResponse(file, { headers: { 'Content-Type': row.mime } })
  })),
]
