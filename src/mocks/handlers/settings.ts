import { http, HttpResponse } from 'msw'
import {
  SETTINGS_AREAS, type FirmInput, type FirmSettings, type PermissionMatrix, type SettingsArea, type TaxCategoryRates, type UserAccount, type UserStatus,
} from '@/features/settings/types'
import { PERMISSIONS, ROLES, type Permission, type Role } from '@/lib/permissions'
import type { LocalizedText } from '@/lib/types'
import { person } from '../access'
import { db, persist } from '../db'
import { nowIso, today } from '../db/clock'
import { parseHundredths, toMoney } from '../db/money'
import type { DbUser } from '../db/types'
import type { DbTemplate } from '../db/types-office'
import { can, fail, guarded, INVALID, invalid, isOneOf, notFound, paginate, readBody, REQUIRED, text, translate, url } from '../http'
import { nextId } from '../ids'
import { defaultPermissions, rolePermissions } from '../permissions'
import { lockOf, neededBy, permissionGroups } from '../role-rules'
import { rateOn } from '../tax-rates'
import { allTemplates, templateFields, toTemplateDetail, toTemplateItem, unknownFields } from '../template-store'
import { normalize } from '../text'

type Errors = Record<string, LocalizedText>
type Body = Record<string, unknown>
const DATE = /^\d{4}-\d{2}-\d{2}$/
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE = /^\+?[\d\s()-]{7,20}$/

const bad = (errors: Errors) => Object.keys(errors).length > 0
const refuse = (request: Request, en: string, ar: string) => fail(409, translate(request, { en, ar }))
const answer = (data: unknown, status = 200) => {
  persist()
  return HttpResponse.json({ data }, { status })
}

const ROLE_AR: Record<Role, string> = {
  admin: 'مدير النظام', partner: 'شريك', consultant: 'مستشار قانوني', accountant: 'محاسب', hr: 'الموارد البشرية', client: 'عميل',
}

/** Every change of the settings stays on record with who made it. */
const log = (user: DbUser, area: SettingsArea, en: string, ar: string) =>
  db.settingsLog.push({ id: nextId('SET-', db.settingsLog), area, text: { en, ar }, by: user.id, at: nowIso() })

// ---------------------------------------------------------------------------------------------
// Users

const statusOf = (u: DbUser): UserStatus => (u.disabled ? 'disabled' : u.invited_on ? 'invited' : 'active')
const isLastAdmin = (u: DbUser) => u.role === 'admin' && !u.disabled && !db.users.some((other) => other !== u && other.role === 'admin' && statusOf(other) === 'active')

const OWN: LocalizedText = {
  en: 'You cannot change your own role or deactivate your own account.', ar: 'لا يمكنك تغيير دورك أو إيقاف حسابك بنفسك.',
}
const LAST_ADMIN: LocalizedText = {
  en: 'This is the last active administrator. Give somebody else that role first.', ar: 'هذا آخر مسؤول نظام نشط. امنح هذا الدور لشخص آخر أولًا.',
}

function toAccount(viewer: DbUser, u: DbUser): UserAccount {
  const manage = can(viewer, 'settings.manage')
  const blocked = u.id === viewer.id ? OWN : isLastAdmin(u) ? LAST_ADMIN : null
  const client = db.clients.find((c) => c.id === u.client_id)
  return {
    id: u.id, name: u.name, title: u.title, email: u.email, role: u.role, status: statusOf(u), client: client ? { id: client.id, name: client.name } : null,
    open_work: {
      matters: db.matters.filter((m) => m.lawyer_id === u.id && m.status !== 'closed').length,
      tasks: db.tasks.filter((t) => t.assignee_id === u.id && !t.completed_at).length,
    },
    is_self: u.id === viewer.id,
    can: { edit: manage, change_role: manage && !blocked && u.role !== 'client', deactivate: manage && !blocked && !u.disabled, activate: manage && Boolean(u.disabled), blocked },
  }
}

function readUser(body: Body, existing?: DbUser) {
  const errors: Errors = {}
  for (const field of ['name_en', 'name_ar', 'title_en', 'title_ar']) if (!text(body[field])) errors[field] = REQUIRED
  const email = text(body.email).toLowerCase()
  if (!email) errors.email = REQUIRED
  else if (!EMAIL.test(email)) errors.email = INVALID
  else if (db.users.some((u) => u !== existing && u.email.toLowerCase() === email)) errors.email = { en: 'Another account uses this email.', ar: 'يستخدم حساب آخر هذا البريد.' }
  const role = isOneOf(ROLES, body.role) ? body.role : null
  const client = db.clients.find((c) => c.id === body.client_id)
  if (!role) errors.role = REQUIRED
  else if (existing && (existing.role === 'client') !== (role === 'client')) {
    errors.role = { en: 'A client account and a staff account cannot turn into each other. Invite a new user.', ar: 'لا يتحول حساب عميل إلى حساب موظف أو العكس. ادعُ مستخدمًا جديدًا.' }
  } else if (role === 'client' && !client) errors.client_id = REQUIRED
  else if (existing && role === 'client' && client!.id !== existing.client_id) {
    errors.client_id = { en: 'A client account stays with its client. Invite a new user.', ar: 'يبقى حساب العميل مع عميله. ادعُ مستخدمًا جديدًا.' }
  }
  return {
    errors, role,
    values: {
      name: { en: text(body.name_en), ar: text(body.name_ar) }, title: { en: text(body.title_en), ar: text(body.title_ar) }, email,
      ...(role === 'client' && client && { client_id: client.id }),
    },
  }
}

function withUser(handler: (info: { target: DbUser; user: DbUser; request: Request }) => Response | Promise<Response>) {
  return guarded('settings.manage', ({ request, params, user }) => {
    const target = db.users.find((u) => u.id === params.id)
    return target ? handler({ target, user, request }) : notFound(request)
  })
}

// ---------------------------------------------------------------------------------------------
// Tax rates

/** What the category means fixes these at zero. */
const FIXED = ['zero', 'exempt', 'out_of_scope']

const toRates = (viewer: DbUser): TaxCategoryRates[] =>
  db.taxCategories.map((category) => {
    const rows = db.taxRates.filter((r) => r.category === category.code).toSorted((a, b) => b.effective_from.localeCompare(a.effective_from))
    const current = rows.find((r) => r.effective_from <= today())
    return {
      code: category.code, name: category.name, fixed: FIXED.includes(category.code),
      rates: rows.map((r) => ({
        id: r.id, rate: toMoney(r.rate), effective_from: r.effective_from, state: r === current ? 'current' : r.effective_from > today() ? 'planned' : 'past',
        can_remove: r.effective_from > today() && can(viewer, 'settings.manage'),
      })),
    }
  })

// ---------------------------------------------------------------------------------------------
// Templates

function readTemplate(body: Body) {
  const errors: Errors = {}
  for (const field of ['name_en', 'name_ar', 'description_en', 'description_ar', 'title', 'text']) if (!text(body[field])) errors[field] = REQUIRED
  if (!isOneOf(['contract', 'correspondence', 'other'], body.category)) errors.category = REQUIRED
  if (!isOneOf(['en', 'ar'], body.language)) errors.language = REQUIRED
  for (const field of ['title', 'text']) {
    const unknown = unknownFields([text(body[field])])
    if (unknown.length > 0) {
      errors[field] = { en: `Unknown field: {{${unknown[0]}}}. Use one from the list.`, ar: `حقل غير معروف: {{${unknown[0]}}}. استخدم حقلًا من القائمة.` }
    }
  }
  return {
    errors,
    values: {
      category: body.category as DbTemplate['category'], language: body.language as DbTemplate['language'],
      name: { en: text(body.name_en), ar: text(body.name_ar) }, description: { en: text(body.description_en), ar: text(body.description_ar) },
      title: text(body.title), paragraphs: text(body.text).split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean),
    },
  }
}

/** Puts the changed template over the one that came with the system. */
function saveTemplate(user: DbUser, row: DbTemplate): DbTemplate {
  const next = { ...row, updated: { by: user.id, at: nowIso() } }
  db.templates = [...db.templates.filter((t) => t.id !== row.id), next]
  return next
}

// ---------------------------------------------------------------------------------------------
// Firm

const flat = (): FirmInput => {
  const { name, address, trn, licence, phone, email, bank } = db.firm
  return {
    name_en: name.en, name_ar: name.ar, address_en: address.en, address_ar: address.ar, trn, licence, phone, email, bank_name_en: bank.name.en,
    bank_name_ar: bank.name.ar, account_name_en: bank.account_name.en, account_name_ar: bank.account_name.ar, iban: bank.iban, swift: bank.swift,
  }
}
/** The stand-ins of the demo data. While one of them is left, printed pages carry a notice. */
const isPlaceholder: Partial<Record<keyof FirmInput, (value: string) => boolean>> = {
  address_en: (v) => v.includes('Example'), address_ar: (v) => v.includes('المثال'), trn: (v) => v === '100000000000003', licence: (v) => /^0+$/.test(v),
  phone: (v) => v.includes('555 0000'), email: (v) => v.endsWith('.example'), bank_name_en: (v) => v.includes('Example'), bank_name_ar: (v) => v.includes('المثال'),
  iban: (v) => v.startsWith('AE00'), swift: (v) => v.startsWith('EXAMPLE'),
}
const placeholders = () => {
  const values = flat()
  return (Object.keys(isPlaceholder) as (keyof FirmInput)[]).filter((key) => isPlaceholder[key]!(values[key]))
}
const toFirm = (): FirmSettings => ({ ...db.firm, placeholders: placeholders() })

/** The check digits of an IBAN (ISO 13616). */
const isIban = (value: string) => /^AE\d{21}$/.test(value) && BigInt(`${value.slice(4)}1014${value.slice(2, 4)}`) % 97n === 1n

export const settingsHandlers = [
  http.get(url('/settings/users'), guarded('settings.view', ({ request, user }) => {
    const params = new URL(request.url).searchParams
    const search = normalize(params.get('search')?.trim() ?? '')
    const is = (name: string, value: string) => !params.get(name) || params.get(name) === value
    const rows = db.users.map((u) => toAccount(user, u))
      .filter((u) => is('role', u.role) && is('status', u.status))
      .filter((u) => normalize([u.name.en, u.name.ar, u.email, u.client?.name.en, u.client?.name.ar].join(' ')).includes(search))
    return HttpResponse.json(paginate(request, rows, {
      name: (u) => translate(request, u.name), email: (u) => u.email, role: (u) => ROLES.indexOf(u.role), status: (u) => u.status,
    }, 'role'))
  })),

  // The demo sends no email. The person can sign in with the demo password.
  http.post(url('/settings/users'), guarded('settings.manage', async ({ request, user }) => {
    const { errors, role, values } = readUser(await readBody(request))
    if (bad(errors) || !role) return invalid(request, errors)
    const invited: DbUser = { ...values, id: nextId('usr_', db.users, 3), role, demo: false, invited_on: today() }
    db.users.push(invited)
    log(user, 'users', `${invited.name.en} invited as ${role}`, `دُعي ${invited.name.ar} بدور ${ROLE_AR[role]}`)
    return answer(toAccount(user, invited), 201)
  })),

  http.put(url('/settings/users/:id'), withUser(async ({ target, user, request }) => {
    const { errors, role, values } = readUser(await readBody(request), target)
    if (bad(errors) || !role) return invalid(request, errors)
    if (role !== target.role) {
      const { blocked } = toAccount(user, target).can
      if (blocked) return fail(409, translate(request, blocked))
      log(
        user, 'users', `Role of ${target.name.en} changed from ${target.role} to ${role}`,
        `تغيّر دور ${target.name.ar} من ${ROLE_AR[target.role]} إلى ${ROLE_AR[role]}`,
      )
    } else log(user, 'users', `Details of ${target.name.en} updated`, `حُدِّثت بيانات ${target.name.ar}`)
    Object.assign(target, values, { role })
    return answer(toAccount(user, target))
  })),

  http.post(url('/settings/users/:id/deactivate'), withUser(({ target, user, request }) => {
    const { blocked, deactivate } = toAccount(user, target).can
    if (blocked) return fail(409, translate(request, blocked))
    if (!deactivate) return refuse(request, 'This account is already deactivated.', 'هذا الحساب موقوف من قبل.')
    target.disabled = true
    log(user, 'users', `${target.name.en} deactivated`, `أُوقف حساب ${target.name.ar}`)
    return answer(toAccount(user, target))
  })),
  http.post(url('/settings/users/:id/activate'), withUser(({ target, user, request }) => {
    if (!target.disabled) return refuse(request, 'This account is active.', 'هذا الحساب نشط.')
    target.disabled = false
    log(user, 'users', `${target.name.en} activated again`, `أُعيد تفعيل حساب ${target.name.ar}`)
    return answer(toAccount(user, target))
  })),

  // ---- Roles

  http.get(url('/settings/roles'), guarded('settings.view', ({ user }) => HttpResponse.json({ data: toMatrix(user) }))),

  http.put(url('/settings/roles/:role'), guarded('settings.manage', async ({ request, params, user }) => {
    const { role } = params
    if (!isOneOf(ROLES, role)) return notFound(request)
    const { permissions } = await readBody(request)
    if (!Array.isArray(permissions) || !permissions.every((p) => isOneOf(PERMISSIONS, p))) return invalid(request, { permissions: INVALID })
    const wanted = PERMISSIONS.filter((p) => permissions.includes(p))
    const before = rolePermissions[role]
    const changed = PERMISSIONS.filter((p) => wanted.includes(p) !== before.includes(p))
    const locked = changed.map((p) => lockOf(role, p)).find((reason) => reason !== null)
    if (locked) return invalid(request, { permissions: locked })
    const alone = wanted.find((p) => neededBy(p) && !wanted.includes(neededBy(p)!))
    if (alone) {
      return invalid(request, { permissions: { en: `${alone} needs ${neededBy(alone)} as well.`, ar: `تحتاج الصلاحية ${alone} إلى ${neededBy(alone)} أيضًا.` } })
    }
    const same = (a: readonly Permission[], b: readonly Permission[]) => a.length === b.length && a.every((p) => b.includes(p))
    if (same(wanted, defaultPermissions[role])) delete db.rolePermissions[role]
    else db.rolePermissions[role] = wanted
    if (changed.length > 0) {
      const list = changed.map((p) => `${wanted.includes(p) ? '+' : '−'}${p}`).join(', ')
      log(user, 'roles', `Permissions of ${role}: ${list}`, `صلاحيات دور ${ROLE_AR[role]}: ${list}`)
    }
    return answer(toMatrix(user))
  })),

  // ---- Tax rates

  http.get(url('/settings/tax-rates'), guarded('settings.view', ({ user }) => HttpResponse.json({ data: toRates(user) }))),

  // Only for days to come, so nothing that was invoiced can change.
  http.post(url('/settings/tax-rates'), guarded('settings.manage', async ({ request, user }) => {
    const body = await readBody(request)
    const errors: Errors = {}
    const category = db.taxCategories.find((c) => c.code === body.category)
    const rate = parseHundredths(body.rate)
    const from = text(body.effective_from)
    if (!category) errors.category = REQUIRED
    else if (FIXED.includes(category.code)) errors.category = { en: 'This category is zero by definition.', ar: 'نسبة هذه الفئة صفر بحكم تعريفها.' }
    if (rate === null || rate > 100_00) errors.rate = INVALID
    if (!DATE.test(from)) errors.effective_from = REQUIRED
    else if (from <= today()) errors.effective_from = { en: 'A new rate starts tomorrow at the earliest.', ar: 'تبدأ النسبة الجديدة غدًا على أقرب تقدير.' }
    else if (db.taxRates.some((r) => r.category === body.category && r.effective_from === from)) errors.effective_from = { en: 'A rate already starts on this day.', ar: 'توجد نسبة تبدأ في هذا اليوم.' }
    if (bad(errors) || !category) return invalid(request, errors)
    if (rate === rateOn(category.code, from)) return invalid(request, { rate: { en: 'This is the rate that applies on that day already.', ar: 'هذه هي النسبة السارية في ذلك اليوم.' } })
    db.taxRates.push({ id: nextId('TAX-', db.taxRates, 3), category: category.code, rate: rate!, effective_from: from, by: user.id })
    log(user, 'tax', `${category.name.en}: ${toMoney(rate!)}% from ${from}`, `${category.name.ar}: ${toMoney(rate!)}% اعتبارًا من ${from}`)
    return answer(toRates(user), 201)
  })),
  http.delete(url('/settings/tax-rates/:id'), guarded('settings.manage', ({ request, params, user }) => {
    const row = db.taxRates.find((r) => r.id === params.id)
    if (!row) return notFound(request)
    if (row.effective_from <= today()) return refuse(request, 'A rate that has started stays on record.', 'تبقى النسبة التي بدأ سريانها في السجل.')
    db.taxRates = db.taxRates.filter((r) => r !== row)
    log(user, 'tax', `Planned rate of ${toMoney(row.rate)}% from ${row.effective_from} removed`, `حُذفت النسبة المخططة ${toMoney(row.rate)}% من ${row.effective_from}`)
    persist()
    return new HttpResponse(null, { status: 204 })
  })),

  // ---- Templates

  http.get(url('/settings/templates'), guarded('settings.view', () =>
    HttpResponse.json({ data: allTemplates().map(toTemplateItem), meta: { fields: templateFields() } }),
  )),
  http.post(url('/settings/templates'), guarded('settings.manage', async ({ request, user }) => {
    const { errors, values } = readTemplate(await readBody(request))
    if (bad(errors)) return invalid(request, errors)
    const row = saveTemplate(user, { ...values, id: nextId('TPL-', db.templates), active: true, updated: null })
    log(user, 'templates', `Template added: ${row.name.en}`, `أُضيف نموذج: ${row.name.ar}`)
    return answer(toTemplateDetail(row), 201)
  })),
  http.get(url('/settings/templates/:id'), guarded('settings.view', ({ request, params }) => {
    const row = allTemplates().find((t) => t.id === params.id)
    return row ? HttpResponse.json({ data: toTemplateDetail(row) }) : notFound(request)
  })),
  http.put(url('/settings/templates/:id'), guarded('settings.manage', async ({ request, params, user }) => {
    const row = allTemplates().find((t) => t.id === params.id)
    if (!row) return notFound(request)
    const { errors, values } = readTemplate(await readBody(request))
    if (bad(errors)) return invalid(request, errors)
    const saved = saveTemplate(user, { ...row, ...values })
    log(user, 'templates', `Template changed: ${saved.name.en}`, `عُدِّل نموذج: ${saved.name.ar}`)
    return answer(toTemplateDetail(saved))
  })),
  http.post(url('/settings/templates/:id/status'), guarded('settings.manage', async ({ request, params, user }) => {
    const row = allTemplates().find((t) => t.id === params.id)
    if (!row) return notFound(request)
    const { active } = await readBody(request)
    if (typeof active !== 'boolean') return invalid(request, { active: REQUIRED })
    const saved = saveTemplate(user, { ...row, active })
    if (active) log(user, 'templates', `Template in use again: ${saved.name.en}`, `أُعيد استخدام نموذج: ${saved.name.ar}`)
    else log(user, 'templates', `Template retired: ${saved.name.en}`, `أُوقف استخدام نموذج: ${saved.name.ar}`)
    return answer(toTemplateDetail(saved))
  })),

  // ---- Firm profile

  http.get(url('/settings/firm'), guarded('settings.view', () => HttpResponse.json({ data: toFirm() }))),
  http.put(url('/settings/firm'), guarded('settings.manage', async ({ request, user }) => {
    const body = await readBody(request)
    const before = flat()
    const errors: Errors = {}
    const next = Object.fromEntries((Object.keys(before) as (keyof FirmInput)[]).map((key) => {
      if (!text(body[key])) errors[key] = REQUIRED
      return [key, text(body[key])]
    })) as unknown as FirmInput
    next.iban = next.iban.replaceAll(' ', '').toUpperCase()
    next.swift = next.swift.toUpperCase()
    // A stand-in may stay as it is while the other details are filled in.
    const check = (key: keyof FirmInput, valid: boolean, message = INVALID) => {
      const kept = isPlaceholder[key]?.(next[key]) && next[key].replaceAll(' ', '') === before[key].replaceAll(' ', '')
      if (!errors[key] && !kept && !valid) errors[key] = message
    }
    check('trn', /^\d{15}$/.test(next.trn), { en: 'A tax registration number has 15 digits.', ar: 'يتكون رقم التسجيل الضريبي من 15 رقمًا.' })
    check('phone', PHONE.test(next.phone))
    check('email', EMAIL.test(next.email))
    check('iban', isIban(next.iban), { en: 'This is not a valid UAE IBAN.', ar: 'رقم الآيبان الإماراتي غير صحيح.' })
    check('swift', /^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(next.swift))
    if (bad(errors)) return invalid(request, errors)
    db.firm = {
      name: { en: next.name_en, ar: next.name_ar }, address: { en: next.address_en, ar: next.address_ar }, trn: next.trn, licence: next.licence, phone: next.phone,
      email: next.email, placeholder: true,
      bank: {
        name: { en: next.bank_name_en, ar: next.bank_name_ar }, account_name: { en: next.account_name_en, ar: next.account_name_ar },
        iban: next.iban.replace(/(.{4})(?=.)/g, '$1 '), swift: next.swift,
      },
    }
    db.firm.placeholder = placeholders().length > 0
    const changed = (Object.keys(before) as (keyof FirmInput)[]).filter((key) => flat()[key] !== before[key])
    if (changed.length > 0) log(user, 'firm', `Firm details changed: ${changed.join(', ')}`, `تغيّرت بيانات المكتب: ${changed.join('، ')}`)
    return answer(toFirm())
  })),

  http.get(url('/settings/activity'), guarded('settings.view', ({ request }) => {
    const area = new URL(request.url).searchParams.get('area')
    const rows = db.settingsLog.filter((row) => !isOneOf(SETTINGS_AREAS, area) || row.area === area).toReversed()
    return HttpResponse.json({ data: rows.map((row) => ({ id: row.id, description: row.text, actor: person(row.by).name, created_at: row.at })) })
  })),
]

function toMatrix(viewer: DbUser): PermissionMatrix {
  return {
    groups: permissionGroups(), changed_roles: ROLES.filter((role) => db.rolePermissions[role] !== undefined), can_edit: can(viewer, 'settings.manage'),
  }
}
