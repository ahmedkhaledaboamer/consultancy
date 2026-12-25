import Ajv2020, { type ValidateFunction } from 'ajv/dist/2020'
import { vi } from 'vitest'
import addFormats from 'ajv-formats'
import { parse } from 'yaml'
import source from '../../../openapi.yaml?raw'
import { ROLES, type Role } from '@/lib/permissions'
import { db, session } from '@/mocks/db'

type Json = Record<string, unknown>
interface Endpoint {
  operationId: string
  tags: string[]
  parameters?: { $ref?: string; name: string; in: string; required?: boolean }[]
  requestBody?: { content: Record<string, unknown> }
  responses: Record<string, Json>
  'x-roles': string[]
}

// Only the written document counts here. What it was made from is not looked at.
export const spec = parse(source) as { paths: Record<string, Record<string, Endpoint>>; components: { responses: Record<string, Json> } }

export interface Operation extends Endpoint {
  method: string
  path: string
}
export const operations: Operation[] = Object.entries(spec.paths).flatMap(([path, methods]) =>
  Object.entries(methods).filter(([key]) => key !== 'servers').map(([method, endpoint]) => ({ ...endpoint, method: method.toUpperCase(), path })),
)
const find = (id: string) => {
  const operation = operations.find((row) => row.operationId === id)
  if (!operation) throw new Error(`openapi.yaml has no operation "${id}"`)
  return operation
}

const ajv = new Ajv2020({ strict: false, allErrors: true, validateSchema: false })
addFormats(ajv)
ajv.addSchema(spec as object, 'api')
const validators = new Map<string, ValidateFunction>()
const pointer = (parts: string[]) => `api#/${parts.map((part) => encodeURIComponent(part.replaceAll('~', '~0').replaceAll('/', '~1'))).join('/')}`

/** What is wrong with a value at one place of the document, or an empty string. */
function problems(parts: string[], value: unknown): string {
  const at = pointer(parts)
  let validate = validators.get(at)
  if (!validate) validators.set(at, (validate = ajv.compile({ $ref: at })))
  return validate(value) ? '' : ajv.errorsText(validate.errors, { separator: '\n' })
}

export const as = (role: Role) => session.start(db.users.find((user) => user.demo && user.role === role)!.id)
export const allowedRoles = ({ 'x-roles': roles }: Operation): Role[] => (roles.includes('everyone') || roles.includes('visitors') ? [...ROLES] : (roles as Role[]))

/** Status codes seen for each operation. */
export const seen = new Map<string, Set<number>>()
export const examples: Record<string, { request?: unknown; response?: unknown }> = {}

/** One row says as much as twenty. */
const shorten = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.slice(0, 1).map(shorten)
  return value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, shorten(item)])) : value
}

export interface Options {
  path?: Record<string, string | number>
  query?: Record<string, string | number>
  body?: unknown
  /** The status that should come back. Without it: the success of the document. */
  status?: number
  key?: string
}

export const isSuccess = (status: number | string) => Number(status) < 400
export const successOf = (operation: Operation) => Number(Object.keys(operation.responses).find(isSuccess))
const isFinancial = (operation: Operation) => (operation.parameters ?? []).some((parameter) => parameter.$ref?.endsWith('/IdempotencyKey'))

/** Sends one request as the document describes it, and compares the question and the answer with the document. */
export async function send<T = never>(id: string, { path = {}, query = {}, body, status, key = crypto.randomUUID() }: Options = {}): Promise<T> {
  const operation = find(id)
  const place = ['paths', operation.path, operation.method.toLowerCase()]
  const name = `${operation.method} ${operation.path}`
  const base = operation.path.startsWith('/sanctum') ? '' : '/api/v1'
  const url = new URL(base + operation.path.replace(/\{(\w+)\}/g, (_, param: string) => {
    if (path[param] === undefined) throw new Error(`${name} needs "${param}"`)
    return encodeURIComponent(path[param])
  }), window.location.origin)
  for (const [param, value] of Object.entries(query)) {
    if (!operation.parameters?.some((parameter) => parameter.name === param || parameter.$ref?.endsWith(`/${param === 'page' ? 'Page' : 'PerPage'}`))) {
      throw new Error(`${name} does not describe the parameter "${param}"`)
    }
    url.searchParams.set(param, String(value))
  }
  const isBytes = body instanceof Blob
  const expected = status ?? successOf(operation)
  if (isSuccess(expected) && !isBytes && (body !== undefined || operation.requestBody)) {
    const wrong = operation.requestBody ? problems([...place, 'requestBody', 'content', 'application/json', 'schema'], body) : 'it takes no body'
    if (wrong) throw new Error(`The request to ${name} does not match openapi.yaml:\n${wrong}`)
  }

  const response = await fetch(url, {
    method: operation.method,
    headers: {
      Accept: 'application/json', 'Accept-Language': 'en', ...(isFinancial(operation) && { 'Idempotency-Key': key }),
      ...(body !== undefined && { 'Content-Type': isBytes ? 'application/octet-stream' : 'application/json' }),
    },
    body: body === undefined ? undefined : isBytes ? body : JSON.stringify(body),
  })
  const isJson = response.headers.get('Content-Type')?.includes('json')
  const answer: unknown = isJson ? await response.json() : response.status === 204 ? undefined : await response.blob()
  if (response.status !== expected) throw new Error(`${name} answered ${response.status} and not ${expected}: ${JSON.stringify(answer)}`)

  const described = operation.responses[response.status]
  if (!described) throw new Error(`${name} answered ${response.status}, which openapi.yaml does not describe`)
  if (isJson) {
    const own = [...place, 'responses', String(response.status)]
    const shared = typeof described.$ref === 'string' ? described.$ref.slice(2).split('/') : own
    const wrong = problems([...shared, 'content', 'application/json', 'schema'], answer)
    if (wrong) throw new Error(`The answer ${response.status} of ${name} does not match openapi.yaml:\n${wrong}\n${JSON.stringify(answer).slice(0, 1500)}`)
  } else if (isSuccess(response.status) && response.status !== 204 && !('application/octet-stream' in ((described.content ?? {}) as Json))) {
    throw new Error(`${name} did not answer with JSON`)
  }

  seen.set(id, (seen.get(id) ?? new Set()).add(response.status))
  if (isSuccess(response.status)) {
    examples[id] ??= { ...(body !== undefined && !isBytes && { request: shorten(body) }), ...(isJson && { response: shorten(answer) }) }
  }
  return (isJson && answer && typeof answer === 'object' && 'data' in answer ? answer.data : answer) as T
}

/** Sends one request again with the same key while the first is still running, which holds it at reading its body. */
export async function sendTwice<T>(id: string, options: Options): Promise<T> {
  const key = crypto.randomUUID()
  let release = () => {}
  const reading = new Promise<void>((resolve) => (release = resolve))
  const read = Request.prototype.json
  const spy = vi.spyOn(Request.prototype, 'json').mockImplementationOnce(async function (this: Request) {
    started()
    await reading
    return read.call(this)
  })
  let started = () => {}
  const running = new Promise<void>((resolve) => (started = resolve))
  const first = send<T>(id, { ...options, key })
  await Promise.race([running, first])
  await send(id, { ...options, key, status: 409 }).finally(release)
  spy.mockRestore()
  return first
}

/** A record of the demo data by the end of its number. The year in front of it depends on the day of the test. */
export const numbered = (rows: { id: string }[], ending: string) => rows.find((row) => row.id.endsWith(ending))!.id
/** An active matter with work, invoices, a case and client money, and one that is confidential. */
export const MATTER = numbered(db.matters, '-005')
export const HIDDEN_MATTER = numbered(db.matters, '-033')
/** An issued invoice of that matter with a credit note. */
export const INVOICE = numbered(db.invoices, '-0028')

/** Uploads a small file and gives back its id. */
export async function upload(name = 'proof.pdf', content = '%PDF-1.4 proof'): Promise<string> {
  const file = new Blob([content])
  const { id } = await send<{ id: string }>('startUpload', { body: { file_name: name, size: file.size } })
  await send('sendUploadPart', { path: { id }, query: { offset: 0 }, body: file })
  return id
}
