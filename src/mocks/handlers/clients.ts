import { http, HttpResponse } from 'msw'
import {
  CLIENT_SOURCES, CLIENT_TYPES, ID_TYPES, LICENCE_AUTHORITIES, RISK_LEVELS, SCREENING_STATUSES,
  type Client, type ClientListItem, type DuplicateClient,
} from '@/features/clients/types'
import { COUNTRIES, EMIRATES, type Emirate } from '@/lib/countries'
import type { LocalizedText } from '@/lib/types'
import { canSeeMatter, person, typed } from '../access'
import { record, toActivity } from '../activity'
import { db, persist } from '../db'
import { nowIso, today } from '../db/clock'
import { parseHundredths, sum, toMoney } from '../db/money'
import type { DbAddress, DbClient, DbUser } from '../db/types'
import {
  fail, guarded, INVALID, invalid, isOneOf, notFound, paginate, readBody, REQUIRED, text, translate, url,
} from '../http'
import { approvalBlockers, DOCUMENTS_BY_TYPE, kycStatus, toKyc } from '../kyc'
import { clientIdentifiers } from '../matching'
import { nameScore, normalize, sameIdentifier } from '../text'

type Errors = Record<string, LocalizedText>

const DUPLICATE_NAME_SCORE = 85
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE = /^\+?[\d\s()-]{7,20}$/
const DATE = /^\d{4}-\d{2}-\d{2}$/

const findClient = (id: unknown) => db.clients.find((c) => c.id === id)
const isOpen = (status: string) => status !== 'closed'

const toListItem = (user: DbUser, client: DbClient): ClientListItem => ({
  id: client.id,
  type: client.type,
  name: client.name,
  status: client.archived ? 'archived' : 'active',
  risk: client.kyc.risk,
  kyc_status: kycStatus(client),
  consultant: person(client.consultant_id),
  phone: client.phone,
  email: client.email,
  open_matters: db.matters.filter((m) => m.client_id === client.id && isOpen(m.status) && canSeeMatter(user, m)).length,
  created_on: client.created_on,
})

const toClient = (user: DbUser, client: DbClient): Client => ({
  ...toListItem(user, client),
  address: client.address,
  city: client.city,
  emirate: client.emirate,
  region: client.region,
  country: client.country,
  participant_id: client.participant_id,
  preferred_language: client.preferred_language,
  source: client.source,
  individual: client.individual,
  company: client.company,
  contacts: client.contacts,
  kyc: toKyc(client),
  archived: client.archived,
})

function validateClient(body: Record<string, unknown>, type: unknown): Errors {
  const errors: Errors = {}
  const need = (...fields: string[]) => {
    for (const field of fields) if (!text(body[field])) errors[field] = REQUIRED
  }
  const check = (field: string, valid: boolean) => {
    if (!errors[field] && !valid) errors[field] = INVALID
  }
  if (!isOneOf(CLIENT_TYPES, type)) return { type: REQUIRED }
  need('name_en', 'name_ar', 'phone', 'email', 'address', 'city', 'country')
  check('country', COUNTRIES.includes(text(body.country)))
  if (body.country === 'AE') {
    need('emirate')
    check('emirate', isOneOf(EMIRATES, body.emirate))
  }
  check('participant_id', !text(body.participant_id) || /^\d{10}$/.test(text(body.participant_id)))
  check('trn', !text(body.trn) || /^\d{15}$/.test(text(body.trn)))
  check('phone', PHONE.test(text(body.phone)))
  check('email', EMAIL.test(text(body.email)))
  check('source', isOneOf(CLIENT_SOURCES, body.source))
  check('preferred_language', isOneOf(['en', 'ar'], body.preferred_language))
  check('consultant_id', db.users.some((u) => u.id === body.consultant_id && isLawyer(u)))
  if (type === 'individual') {
    need('nationality', 'id_number', 'id_expires_on')
    check('id_type', isOneOf(ID_TYPES, body.id_type))
    check('id_expires_on', DATE.test(text(body.id_expires_on)))
  } else {
    need('licence_number', 'licence_expires_on')
    check('licence_authority', isOneOf(LICENCE_AUTHORITIES, body.licence_authority))
    check('licence_expires_on', DATE.test(text(body.licence_expires_on)))
    if (!text(body.signatory_en) && !text(body.signatory_ar)) errors.signatory_en = REQUIRED
    const shares = readOwners(body).map((o) => parseHundredths(o.percent))
    if (shares.length === 0 || shares.some((share) => !share)) errors.owners = INVALID
    else if (sum(shares as number[]) > 100_00) {
      errors.owners = { en: 'Ownership adds up to more than 100%.', ar: 'مجموع نسب الملكية يتجاوز 100%.' }
    }
  }
  return errors
}

function readOwners(body: Record<string, unknown>) {
  return (Array.isArray(body.owners) ? (body.owners as Record<string, unknown>[]) : []).map((owner) => ({
    name: { en: text(owner.name_en), ar: text(owner.name_ar) },
    percent: text(owner.percent),
  }))
}

/** Unchanged text keeps its translation. */
const keep = (old: LocalizedText | undefined, value: unknown) => (old && [old.en, old.ar].includes(text(value)) ? old : typed(value))

function readAddress(body: Record<string, unknown>, old?: DbClient): DbAddress & Pick<DbClient, 'participant_id'> {
  const inUae = body.country === 'AE'
  return {
    address: keep(old?.address, body.address),
    city: keep(old?.city, body.city),
    emirate: inUae ? (body.emirate as Emirate) : null,
    region: inUae ? typed('') : keep(old?.region, body.region),
    country: text(body.country),
    // Only numbers of the UAE are kept. A buyer abroad gets the address the rules give for exports.
    participant_id: (inUae && text(body.participant_id)) || null,
  }
}

const readDetails = (body: Record<string, unknown>, type: DbClient['type']) => ({
  type,
  name: { en: text(body.name_en), ar: text(body.name_ar) },
  consultant_id: text(body.consultant_id),
  phone: text(body.phone),
  email: text(body.email),
  preferred_language: body.preferred_language as DbClient['preferred_language'],
  source: body.source as DbClient['source'],
  individual: type === 'individual'
    ? ({
        nationality: text(body.nationality),
        id_type: body.id_type,
        id_number: text(body.id_number),
        id_expires_on: text(body.id_expires_on),
        in_business: body.in_business === true,
        trn: (body.in_business === true && text(body.trn)) || null,
      } as DbClient['individual'])
    : null,
  company: type === 'company'
    ? ({
        licence_number: text(body.licence_number),
        licence_authority: body.licence_authority,
        licence_expires_on: text(body.licence_expires_on),
        trn: text(body.trn) || null,
        signatory: { en: text(body.signatory_en), ar: text(body.signatory_ar) },
        owners: readOwners(body).map((o) => ({ ...o, percent: toMoney(parseHundredths(o.percent)!) })),
      } as DbClient['company'])
    : null,
})

export const isLawyer = (user: DbUser) => !user.disabled && (user.role === 'partner' || user.role === 'consultant')

/** Tax details do not say who somebody is. */
const identityOf = ({ name, individual, company }: Pick<DbClient, 'name' | 'individual' | 'company'>) =>
  JSON.stringify([name, individual && { ...individual, in_business: null, trn: null }, company && { ...company, trn: null }])

const SHORT_REASON: LocalizedText = { en: 'Give a reason of at least 10 characters.', ar: 'اكتب سببًا من 10 أحرف على الأقل.' }
export const reasonError = (reason: unknown): Errors | null => (text(reason).length < 10 ? { reason: SHORT_REASON } : null)

export const clientHandlers = [
  http.get(url('/consultants'), guarded('matters.view', () =>
    HttpResponse.json({ data: db.users.filter(isLawyer).map((u) => ({ id: u.id, name: u.name, title: u.title })) }),
  )),

  http.get(url('/clients'), guarded('clients.view', ({ request, user }) => {
    const params = new URL(request.url).searchParams
    const search = normalize(params.get('search')?.trim() ?? '')
    const is = (name: string, value: string | null) => !params.get(name) || params.get(name) === value
    const rows = db.clients
      .filter((c) => {
        const haystack = [c.id, c.name.en, c.name.ar, c.email, c.phone, c.phone.replaceAll(' ', ''), ...clientIdentifiers(c)]
        return normalize(haystack.join(' ')).includes(search)
      })
      .map((c) => toListItem(user, c))
      .filter((c) =>
        is('type', c.type) && is('status', c.status) && is('risk', c.risk) && is('consultant', c.consultant.id) &&
        is('kyc', c.kyc_status),
      )
    const risk = { low: 1, medium: 2, high: 3 }
    return HttpResponse.json(paginate(request, rows, {
      name: (c) => translate(request, c.name),
      created_on: (c) => c.created_on,
      risk: (c) => (c.risk ? risk[c.risk] : 0),
      open_matters: (c) => c.open_matters,
      id: (c) => c.id,
    }, 'name'))
  })),

  http.get(url('/clients/duplicates'), guarded('clients.manage', ({ request }) => {
    const params = new URL(request.url).searchParams
    const names = [params.get('name_en') ?? '', params.get('name_ar') ?? '']
    const identifier = params.get('identifier') ?? ''
    const data = db.clients
      .filter((c) => c.id !== params.get('except'))
      .flatMap((c): DuplicateClient[] => {
        const item = { id: c.id, name: c.name, status: c.archived ? 'archived' : 'active' } as const
        if (clientIdentifiers(c).some((id) => sameIdentifier(id, identifier))) return [{ ...item, matched_on: 'identifier' }]
        const score = Math.max(nameScore(names[0]!, c.name.en), nameScore(names[1]!, c.name.ar))
        return score >= DUPLICATE_NAME_SCORE ? [{ ...item, matched_on: 'name' }] : []
      })
    return HttpResponse.json({ data: data.slice(0, 5) })
  })),

  http.post(url('/clients'), guarded('clients.manage', async ({ request, user }) => {
    const body = await readBody(request)
    const errors = validateClient(body, body.type)
    if (Object.keys(errors).length > 0) return invalid(request, errors)
    const type = body.type as DbClient['type']
    const client: DbClient = {
      id: `CL-${1001 + db.clients.length}`,
      ...readDetails(body, type),
      ...readAddress(body),
      created_on: today(),
      archived: null,
      contacts: [],
      kyc: {
        status: 'pending', risk: null, pep: false, screening: 'not_started', screened_on: null, decisions: [],
        documents: DOCUMENTS_BY_TYPE[type].map((key) => ({ key, received_on: null, expires_on: null })),
      },
    }
    db.clients.push(client)
    record(user, { client_id: client.id }, 'Client record created', 'أُنشئ سجل العميل')
    persist()
    return HttpResponse.json({ data: toClient(user, client) }, { status: 201 })
  })),

  http.get(url('/clients/:id'), guarded('clients.view', ({ request, params, user }) => {
    const client = findClient(params.id)
    return client ? HttpResponse.json({ data: toClient(user, client) }) : notFound(request)
  })),

  http.put(url('/clients/:id'), guarded('clients.manage', async ({ request, params, user }) => {
    const client = findClient(params.id)
    if (!client) return notFound(request)
    const body = await readBody(request)
    const errors = validateClient(body, client.type)
    if (Object.keys(errors).length > 0) return invalid(request, errors)
    const before = identityOf(client)
    Object.assign(client, readDetails(body, client.type), readAddress(body, client))
    record(user, { client_id: client.id }, 'Client details updated', 'حُدِّثت بيانات العميل')
    if (client.kyc.status === 'approved' && identityOf(client) !== before) {
      client.kyc.status = 'pending'
      record(user, { client_id: client.id }, 'KYC returned to review because identity details changed', 'أُعيد ملف اعرف عميلك إلى المراجعة بسبب تغيير بيانات الهوية')
    }
    persist()
    return HttpResponse.json({ data: toClient(user, client) })
  })),

  http.post(url('/clients/:id/archive'), guarded('clients.manage', async ({ request, params, user }) => {
    const client = findClient(params.id)
    if (!client) return notFound(request)
    const { reason } = await readBody(request)
    const errors = reasonError(reason)
    if (errors) return invalid(request, errors)
    if (db.matters.some((m) => m.client_id === client.id && isOpen(m.status))) {
      return fail(422, translate(request, {
        en: 'This client still has open matters. Close them before archiving.',
        ar: 'لا تزال لدى هذا العميل ملفات مفتوحة. أغلقها قبل الأرشفة.',
      }))
    }
    client.archived = { reason: typed(reason), on: today() }
    record(user, { client_id: client.id }, 'Client archived', 'أُرشف العميل')
    persist()
    return HttpResponse.json({ data: toClient(user, client) })
  })),

  http.post(url('/clients/:id/restore'), guarded('clients.manage', ({ request, params, user }) => {
    const client = findClient(params.id)
    if (!client) return notFound(request)
    client.archived = null
    record(user, { client_id: client.id }, 'Client restored', 'استُعيد العميل من الأرشيف')
    persist()
    return HttpResponse.json({ data: toClient(user, client) })
  })),

  http.put(url('/clients/:id/kyc'), guarded('clients.manage', async ({ request, params, user }) => {
    const client = findClient(params.id)
    if (!client) return notFound(request)
    const { risk, pep, screening, documents } = await readBody(request)
    if (risk !== null && !isOneOf(RISK_LEVELS, risk)) return invalid(request, { risk: INVALID })
    if (!isOneOf(SCREENING_STATUSES, screening)) return invalid(request, { screening: INVALID })
    if (pep && risk !== 'high') {
      return invalid(request, {
        risk: { en: 'A politically exposed person must be rated high risk.', ar: 'يجب تصنيف الشخص المعرّض سياسيًا بدرجة مخاطر عالية.' },
      })
    }
    const kyc = client.kyc
    const ratingChanged = kyc.risk !== risk || kyc.pep !== Boolean(pep)
    if (kyc.screening !== screening) kyc.screened_on = screening === 'not_started' ? null : today()
    Object.assign(kyc, { risk, pep: Boolean(pep), screening })
    for (const row of Array.isArray(documents) ? (documents as Record<string, unknown>[]) : []) {
      const document = kyc.documents.find((d) => d.key === row.key)
      if (!document) continue
      document.received_on = row.received ? (document.received_on ?? today()) : null
      document.expires_on = text(row.expires_on) || null
    }
    record(user, { client_id: client.id }, 'KYC details updated', 'حُدِّثت بيانات اعرف عميلك')
    // An approval only covers what the approver saw.
    if (kyc.status === 'approved' && (ratingChanged || approvalBlockers(client).length > 0)) {
      kyc.status = 'pending'
      record(user, { client_id: client.id }, 'KYC returned to review because the file changed', 'أُعيد ملف اعرف عميلك إلى المراجعة بسبب تغيّر بياناته')
    }
    persist()
    return HttpResponse.json({ data: toClient(user, client) })
  })),

  http.post(url('/clients/:id/kyc/decision'), guarded('kyc.approve', async ({ request, params, user }) => {
    const client = findClient(params.id)
    if (!client) return notFound(request)
    const { decision, reason } = await readBody(request)
    if (!isOneOf(['approved', 'rejected'], decision)) return invalid(request, { decision: INVALID })
    const errors = reasonError(reason)
    if (errors) return invalid(request, errors)
    const blockers = approvalBlockers(client)
    if (decision === 'approved' && blockers.length > 0) {
      const separator = translate(request, { en: '; ', ar: '؛ ' })
      return fail(422, translate(request, {
        en: `KYC cannot be approved yet: ${blockers.map((b) => b.en).join(separator)}.`,
        ar: `لا يمكن اعتماد الملف بعد: ${blockers.map((b) => b.ar).join(separator)}.`,
      }))
    }
    client.kyc.status = decision
    client.kyc.decisions.push({
      id: `KD-${client.kyc.decisions.length + 1}`, decision, reason: typed(reason), by: user.id, created_at: nowIso(),
    })
    if (decision === 'approved') record(user, { client_id: client.id }, 'KYC approved', 'اعتُمد ملف اعرف عميلك')
    else record(user, { client_id: client.id }, 'KYC rejected', 'رُفض ملف اعرف عميلك')
    persist()
    return HttpResponse.json({ data: toClient(user, client) })
  })),

  http.post(url('/clients/:id/contacts'), guarded('clients.manage', ({ request, params, user }) =>
    saveContact(request, params, user),
  )),
  http.put(url('/clients/:id/contacts/:contactId'), guarded('clients.manage', ({ request, params, user }) =>
    saveContact(request, params, user),
  )),
  http.delete(url('/clients/:id/contacts/:contactId'), guarded('clients.manage', ({ request, params, user }) => {
    const client = findClient(params.id)
    if (!client) return notFound(request)
    client.contacts = client.contacts.filter((c) => c.id !== params.contactId)
    record(user, { client_id: client.id }, 'Contact removed', 'حُذفت جهة اتصال')
    persist()
    return new HttpResponse(null, { status: 204 })
  })),

  http.get(url('/clients/:id/activity'), guarded('clients.view', ({ request, params, user }) => {
    if (!findClient(params.id)) return notFound(request)
    const rows = db.activities.filter(
      (a) => a.client_id === params.id && (!a.matter_id || canSeeMatter(user, db.matters.find((m) => m.id === a.matter_id)!)),
    )
    return HttpResponse.json({ data: toActivity(rows) })
  })),
]

async function saveContact(request: Request, params: Record<string, unknown>, user: DbUser) {
  const client = findClient(params.id)
  if (!client) return notFound(request)
  const existing = client.contacts.find((c) => c.id === params.contactId)
  if (params.contactId && !existing) return notFound(request)
  const body = await readBody(request)
  const errors: Errors = {}
  if (!text(body.name_en) && !text(body.name_ar)) errors.name_en = REQUIRED
  if (!text(body.phone) && !text(body.email)) errors.phone = REQUIRED
  else if (text(body.phone) && !PHONE.test(text(body.phone))) errors.phone = INVALID
  if (text(body.email) && !EMAIL.test(text(body.email))) errors.email = INVALID
  if (Object.keys(errors).length > 0) return invalid(request, errors)

  const position = text(body.position)
  const contact = {
    id: existing?.id ?? `CT-${Math.max(0, ...client.contacts.map((c) => Number(c.id.slice(3)))) + 1}`,
    name: { en: text(body.name_en), ar: text(body.name_ar) },
    position: existing && [existing.position.en, existing.position.ar].includes(position) ? existing.position : typed(position),
    phone: text(body.phone),
    email: text(body.email),
    primary: Boolean(body.primary) || client.contacts.length === 0,
  }
  if (contact.primary) for (const other of client.contacts) other.primary = false
  if (existing) {
    Object.assign(existing, contact)
    record(user, { client_id: client.id }, 'Contact updated', 'حُدِّثت جهة اتصال')
  } else {
    client.contacts.push(contact)
    record(user, { client_id: client.id }, 'Contact added', 'أُضيفت جهة اتصال')
  }
  persist()
  return HttpResponse.json({ data: contact }, { status: existing ? 200 : 201 })
}
