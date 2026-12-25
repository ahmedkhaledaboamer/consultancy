import { modules } from './index'
import { defaultPermissions } from '@/mocks/permissions'
import type { Role } from '@/lib/permissions'
import type { Access, Operation, Success } from './types'

export type Json = Record<string, unknown>
export type Schemas = Record<string, Json>
/** Recorded from the mock API by the contract test. */
export type Examples = Record<string, { request?: unknown; response?: unknown }>
/** Addresses in the application that use an operation. */
export type Screens = Record<string, string[]>

const ref = (name: string): Json => ({ $ref: `#/components/schemas/${name}` })
const json = (schema: Json, example?: unknown): Json => ({
  'application/json': { schema, ...(example !== undefined && { example }) },
})

const ERROR_NAMES: Record<number, string> = {
  401: 'Unauthenticated', 403: 'Forbidden', 404: 'NotFound', 409: 'Conflict', 410: 'Gone', 419: 'CsrfExpired', 422: 'ValidationFailed',
  429: 'TooManyRequests', 500: 'ServerError', 507: 'InsufficientStorage',
}
/** Never sent by the mock. They come with Laravel, and the client handles them. */
export const BACKEND_ONLY = [419, 429, 500]

const pathParams = (path: string) => [...path.matchAll(/\{(\w+)\}/g)].map((match) => match[1]!)

/** Every error of an operation, with what is special about it here, or null for the general meaning. */
export function errorsOf(operation: Operation): Map<number, string | null> {
  const special = operation.errors ?? {}
  const statuses = new Set<number>(Object.keys(special).map(Number))
  if (operation.access !== 'public') statuses.add(401)
  if (operation.access && operation.access !== 'public') statuses.add(403)
  if (pathParams(operation.path).length > 0 && !operation.neverMissing) statuses.add(404)
  if (operation.validation) statuses.add(422)
  if (operation.financial) statuses.add(409)
  if (operation.method !== 'get') statuses.add(419)
  for (const status of [429, 500]) statuses.add(status)
  return new Map(
    [...statuses].toSorted((a, b) => a - b).map((status) => [
      status,
      special[status as 409] ?? (status === 409 && operation.financial ? 'A request with the same key is still running.' : null),
    ]),
  )
}

function allows(access: Access, role: Role): boolean {
  if (typeof access === 'string') return defaultPermissions[role].includes(access)
  return 'any' in access ? access.any.some((part) => allows(part, role)) : access.all.every((part) => allows(part, role))
}

/** Who may send it while nobody has changed the roles, as decided by src/mocks/permissions.ts. */
export function rolesOf(operation: Operation): Role[] | 'everyone' | 'visitors' {
  const { access } = operation
  if (access === 'public') return 'visitors'
  if (access === null) return 'everyone'
  return (Object.keys(defaultPermissions) as Role[]).filter((role) => allows(access, role))
}

/** `a` and (`b` or `c`) */
export function accessText(access: Access, inside = false): string {
  if (typeof access === 'string') return `\`${access}\``
  const text = 'any' in access ? access.any.map((part) => accessText(part, true)).join(' or ') : access.all.map((part) => accessText(part, true)).join(' and ')
  return inside ? `(${text})` : text
}

/** `CaseStatus|A case status.` names the enum of a filter. */
export function queryOf(operation: Operation): { name: string; description: string; type: string | null; required: boolean }[] {
  return Object.entries(operation.query ?? {}).map(([name, text]) => {
    const [, type, description] = /^(?:(\w+)\|)?([\s\S]*)$/.exec(text)!
    return { name, description: description!, type: type ?? null, required: description!.startsWith('Required') }
  })
}

const sortValues = (fields: string[]) => fields.flatMap((field) => [field, `-${field}`])

function successSchema(ok: Exclude<Success, { status: 204 } | { file: true }>): Json {
  const envelope = (properties: Json): Json => ({
    type: 'object', properties, required: Object.keys(properties), additionalProperties: false,
  })
  if ('message' in ok) return ref('Message')
  if ('one' in ok) return envelope({ data: ok.nullable ? { anyOf: [ref(ok.one), { type: 'null' }] } : ref(ok.one) })
  if ('list' in ok) return envelope({ data: { type: 'array', items: ref(ok.list) }, ...(ok.meta && { meta: ref(ok.meta) }) })
  return envelope({ data: { type: 'array', items: ref(ok.page) }, meta: ref(ok.meta ?? 'PaginationMeta') })
}

const bullets = (items: string[] | undefined) => (items ?? []).map((item) => `- ${item}`).join('\n')

/** The same facts as the Markdown shows, for readers of the YAML alone. */
function describe(operation: Operation): string {
  const { rules, effects, matter, validation, audit } = operation
  return [
    matter && `**Record access.** ${matter}`,
    validation && `**Validation**\n\n${bullets(Object.entries(validation).map(([field, rule]) => `\`${field}\`: ${rule}`))}`,
    rules && `**Rules**\n\n${bullets(rules)}`,
    effects && `**Side effects**\n\n${bullets(effects)}`,
    audit !== undefined && `**Activity history.** ${audit ?? 'The mock records nothing. The backend has to.'}`,
  ].filter(Boolean).join('\n\n') || operation.summary
}

function toOperation(tag: string, operation: Operation, examples: Examples, screens: Screens): Json {
  const { ok } = operation
  const example = examples[operation.id]
  const parameters: Json[] = [
    ...pathParams(operation.path).map((name): Json => ({
      name, in: 'path', required: true, description: operation.params?.[name] ?? 'The id of the record.',
      schema: name === 'number' ? { type: 'integer', minimum: 1 } : { type: 'string' },
    })),
    ...queryOf(operation).map(({ name, description, type, required }): Json => ({
      name, in: 'query', required, description, schema: type ? ref(type) : { type: name === 'offset' ? 'integer' : 'string' },
    })),
  ]
  if ('page' in ok && ok.sort.length > 0) {
    parameters.push(
      { $ref: '#/components/parameters/Page' }, { $ref: '#/components/parameters/PerPage' },
      {
        name: 'sort', in: 'query', required: false, description: `Default: \`${ok.defaultSort}\`. A leading minus turns the order around.`,
        schema: { type: 'string', enum: sortValues(ok.sort), default: ok.defaultSort },
      },
    )
  }
  if (operation.financial) parameters.push({ $ref: '#/components/parameters/IdempotencyKey' })

  const responses: Json = {}
  if (ok.status === 204) responses['204'] = { description: 'Done. No content.' }
  else if ('file' in ok) {
    responses['200'] = { description: 'The bytes of the file.', content: { 'application/octet-stream': { schema: { type: 'string', format: 'binary' } } } }
  } else {
    responses[ok.status] = { description: ok.status === 201 ? 'Created.' : 'Done.', content: json(successSchema(ok), example?.response) }
  }
  for (const [status, special] of errorsOf(operation)) {
    responses[status] = { $ref: `#/components/responses/${ERROR_NAMES[status]!}`, ...(special && { description: special }) }
  }

  const roles = rolesOf(operation)
  return {
    operationId: operation.id,
    tags: [tag],
    summary: operation.summary,
    description: describe(operation),
    security: operation.access === 'public' ? (operation.method === 'get' ? [] : [{ csrf: [] }])
      : operation.method === 'get' ? [{ session: [] }] : [{ session: [], csrf: [] }],
    'x-permission': operation.access,
    'x-roles': roles === 'everyone' || roles === 'visitors' ? [roles] : roles,
    'x-screens': screens[operation.id] ?? [],
    ...(parameters.length > 0 && { parameters }),
    ...(operation.body && {
      requestBody: {
        required: true,
        content: operation.body === 'binary'
          ? { 'application/octet-stream': { schema: { type: 'string', format: 'binary' } } }
          : json(ref(operation.body), example?.request),
      },
    }),
    responses,
  }
}

const message = (description: string, example: string, schema = 'Message'): Json => ({ description, content: json(ref(schema), { message: example }) })

export function buildSpec(schemas: Schemas, examples: Examples, screens: Screens): Json {
  const paths: Record<string, Json> = {
    '/sanctum/csrf-cookie': {
      servers: [{ url: '/', description: 'Not under /api/v1.' }],
      get: {
        operationId: 'getCsrfCookie', tags: ['auth'], summary: 'Sets the cookies for the CSRF check.',
        description: 'Part of Laravel Sanctum. Sent before the login, and again after a 419.', security: [],
        'x-permission': 'public', 'x-roles': ['visitors'], 'x-screens': ['/login'],
        responses: {
          204: { description: 'Done. Sets the cookie `XSRF-TOKEN`.' }, 429: { $ref: '#/components/responses/TooManyRequests' },
          500: { $ref: '#/components/responses/ServerError' },
        },
      },
    },
  }
  for (const module of modules) {
    for (const operation of module.operations) {
      ;(paths[operation.path] ??= {})[operation.method] = toOperation(module.name, operation, examples, screens)
    }
  }
  return {
    openapi: '3.1.0',
    info: {
      title: 'Legal ERP API',
      version: '1.0.0',
      summary: 'The API that the frontend expects.',
      description: [
        'Generated from the TypeScript types and the mock API of the frontend. Do not edit it: change `contract/` and run `npm run contract:build`.',
        '`x-permission` is one permission, or several under `any` or `all`. `x-roles` lists who has them by default: an administrator can change the roles.',
        'API-CONTRACT.md has the general rules, and what is required of the backend but not in the mock yet.',
      ].join('\n\n'),
      license: { name: 'Proprietary', identifier: 'LicenseRef-Proprietary' },
    },
    servers: [{ url: '/api/v1', description: 'On the host of `VITE_API_URL`.' }],
    tags: modules.map(({ name, title, description }) => ({ name, 'x-displayName': title, description })),
    paths,
    components: {
      securitySchemes: {
        session: { type: 'apiKey', in: 'cookie', name: 'laravel_session', description: 'The session of Laravel Sanctum. The name follows the settings of the backend.' },
        csrf: { type: 'apiKey', in: 'header', name: 'X-XSRF-TOKEN', description: 'The value of the cookie `XSRF-TOKEN`, on every request that changes something.' },
      },
      parameters: {
        Page: { name: 'page', in: 'query', required: false, description: 'Starts at 1.', schema: { type: 'integer', minimum: 1, default: 1 } },
        PerPage: { name: 'per_page', in: 'query', required: false, description: 'Rows on a page.', schema: { type: 'integer', minimum: 1, maximum: 100, default: 10 } },
        IdempotencyKey: {
          name: 'Idempotency-Key', in: 'header', required: true,
          description: 'A UUID made once for each attempt of the user and kept for every repetition. The answer of the first request is sent again, and nothing happens twice.',
          schema: { type: 'string', format: 'uuid' },
        },
      },
      responses: {
        Unauthenticated: message('Nobody is signed in, or the session has ended. The client clears what it holds and shows the login page.', 'Unauthenticated.'),
        Forbidden: message('The role lacks the permission, or the user may not see this record. The message never says which.', 'This action is unauthorized.'),
        NotFound: message('There is no such record.', 'Not found.'),
        Conflict: message('The state of the record does not allow this.', 'A closed matter cannot be changed.'),
        Gone: message('The file is no longer stored.', 'This file is no longer stored.'),
        CsrfExpired: message('The CSRF token is missing or too old. The client gets a new one and repeats the request once. Required of the backend, not in the mock.', 'CSRF token mismatch.'),
        ValidationFailed: {
          description: 'Something in the request is not valid.',
          content: json(ref('ValidationError'), { message: 'This field is required.', errors: { name_en: ['This field is required.'] } }),
        },
        TooManyRequests: {
          ...message('Too many requests. Required of the backend, not in the mock.', 'Too Many Attempts.'),
          headers: { 'Retry-After': { description: 'Seconds to wait.', schema: { type: 'integer' } } },
        },
        InsufficientStorage: message('There is no room left for the file.', 'There is no room left for this file.'),
        ServerError: message('A fault on the server, without details. The mock never sends it, except in the review scenario `error`.', 'Server Error'),
      },
      schemas,
    },
  }
}
