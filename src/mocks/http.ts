import { HttpResponse, type HttpResponseResolver, type PathParams } from 'msw'
import type { Permission } from '@/lib/permissions'
import type { LocalizedText } from '@/lib/types'
import { db, session } from './db'
import type { DbUser } from './db/types'
import { rolePermissions } from './permissions'

/** Matches the API whatever host VITE_API_URL points at. */
export const url = (path: string) => `*/api/v1${path}`

/** Laravel localises messages from the Accept-Language header. */
export function translate(request: Request, text: LocalizedText): string {
  return request.headers.get('Accept-Language')?.startsWith('ar') ? text.ar : text.en
}

export const fail = (status: number, message: string) => HttpResponse.json({ message }, { status })

export function invalid(request: Request, errors: Record<string, LocalizedText>) {
  const translated = Object.fromEntries(
    Object.entries(errors).map(([field, text]) => [field, [translate(request, text)]]),
  )
  return HttpResponse.json(
    { message: Object.values(translated)[0]?.[0] ?? '', errors: translated },
    { status: 422 },
  )
}

type Info = Parameters<HttpResponseResolver<PathParams>>[0]

/** Wraps a handler with the authentication and permission checks of the real API. */
export function guarded(
  permission: Permission | null,
  handler: (info: Info & { user: DbUser }) => Response | Promise<Response>,
): HttpResponseResolver<PathParams> {
  return (info) => {
    const user = db.users.find((u) => u.id === session.userId && !u.disabled)
    if (!user) {
      return fail(401, translate(info.request, { en: 'Unauthenticated.', ar: 'يجب تسجيل الدخول.' }))
    }
    if (permission && !can(user, permission)) {
      return fail(403, translate(info.request, { en: 'This action is unauthorized.', ar: 'هذا الإجراء غير مصرح به.' }))
    }
    return handler({ ...info, user })
  }
}

export const can = (user: DbUser, permission: Permission) => !user.disabled && rolePermissions[user.role].includes(permission)

export async function readBody(request: Request): Promise<Record<string, unknown>> {
  const body: unknown = await request.json().catch(() => null)
  return body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
}

export const notFound = (request: Request) => fail(404, translate(request, { en: 'Not found.', ar: 'غير موجود.' }))
export const forbidden = (request: Request) =>
  fail(403, translate(request, { en: 'This action is unauthorized.', ar: 'هذا الإجراء غير مصرح به.' }))

export const REQUIRED: LocalizedText = { en: 'This field is required.', ar: 'هذا الحقل مطلوب.' }
export const INVALID: LocalizedText = { en: 'This value is not valid.', ar: 'هذه القيمة غير صحيحة.' }

/** A trimmed string, or empty when the field is missing. */
export const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')

export const isOneOf = <T extends string>(values: readonly T[], value: unknown): value is T =>
  values.includes(value as T)

/** Laravel's paginated collection. `sort` is a field name, with a leading minus for descending. */
export function paginate<T>(
  request: Request,
  rows: T[],
  sorters: Record<string, (row: T) => string | number>,
  defaultSort: string,
) {
  const params = new URL(request.url).searchParams
  const number = (name: string, fallback: number) => Math.max(1, Math.trunc(Number(params.get(name))) || fallback)
  const requested = params.get('sort') ?? defaultSort
  const sort = requested.replace(/^-/, '') in sorters ? requested : defaultSort
  const value = sorters[sort.replace(/^-/, '')]!
  const direction = sort.startsWith('-') ? -1 : 1
  const collator = new Intl.Collator(request.headers.get('Accept-Language') ?? 'en', { numeric: true })
  const sorted = rows.toSorted((a, b) => {
    const [x, y] = [value(a), value(b)]
    return direction * (typeof x === 'number' && typeof y === 'number' ? x - y : collator.compare(String(x), String(y)))
  })
  const per_page = Math.min(100, number('per_page', 10))
  const last_page = Math.max(1, Math.ceil(rows.length / per_page))
  const current_page = Math.min(number('page', 1), last_page)
  return {
    data: sorted.slice((current_page - 1) * per_page, current_page * per_page),
    meta: { current_page, last_page, per_page, total: rows.length },
  }
}
