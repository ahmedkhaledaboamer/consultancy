import { modules } from './index'
import { accessText, BACKEND_ONLY, errorsOf, queryOf, rolesOf, type Examples, type Json, type Schemas, type Screens } from './openapi'
import { PERMISSIONS, ROLES } from '@/lib/permissions'
import { defaultPermissions } from '@/mocks/permissions'
import type { ContractModule, Operation } from './types'

const cell = (text: string) => text.replaceAll('|', '\\|').replaceAll('\n', ' ')
export const table = (head: string[], rows: string[][]) =>
  [head, head.map(() => '---'), ...rows].map((row) => `| ${row.map(cell).join(' | ')} |`).join('\n')
const code = (text: string) => `\`${text}\``
const list = (items: string[]) => items.map((item) => `- ${item}`).join('\n')
const block = (value: unknown) => `\`\`\`json\n${JSON.stringify(value, null, 2)}\n\`\`\``

const sentence = (text: string) => (/[.!?]$/.test(text) ? text : `${text}.`)
const MEANING: Record<number, string> = {
  401: 'Nobody is signed in', 403: 'No permission, or the record may not be seen', 404: 'No such record', 409: 'The state does not allow it',
  410: 'The file is gone', 419: 'CSRF token expired', 422: 'Not valid', 429: 'Too many requests', 500: 'Fault on the server', 507: 'No room left',
}

function rolesText(operation: Operation): string {
  const { access } = operation
  if (access === 'public') return 'Everybody, also without a session'
  if (access === null) return 'Every signed-in user'
  return `${(rolesOf(operation) as string[]).join(', ')} (${accessText(access)})`
}

/** A type as a reader wants to see it. */
export function typeText(schema: Json): string {
  if (typeof schema.$ref === 'string') {
    const name = schema.$ref.split('/').at(-1)!
    return `[${name}](#${name.toLowerCase()})`
  }
  if (Array.isArray(schema.anyOf)) return [...new Set((schema.anyOf as Json[]).map(typeText))].join(' or ')
  if ('const' in schema) return code(JSON.stringify(schema.const))
  if (Array.isArray(schema.enum)) return (schema.enum as unknown[]).map((value) => code(String(value))).join(', ')
  if (schema.type === 'array') return `list of ${schema.items ? typeText(schema.items as Json) : 'values'}`
  if (schema.type === 'object') {
    const fields = Object.entries((schema.properties ?? {}) as Record<string, Json>)
    if (fields.length === 0) return 'object'
    const required = (schema.required ?? []) as string[]
    return `{ ${fields.map(([name, value]) => `${name}${required.includes(name) ? '' : '?'}: ${typeText(value)}`).join('; ')} }`
  }
  if (Array.isArray(schema.type)) return (schema.type as string[]).join(' or ')
  return String(schema.type ?? 'anything')
}

function bodyText(operation: Operation, schemas: Schemas): string {
  if (!operation.body) return 'None.'
  if (operation.body === 'binary') return 'The bytes of the part, as `application/octet-stream`.'
  const schema = schemas[operation.body]!
  const properties = schema.properties as Record<string, Json> | undefined
  if (!properties) return `[${operation.body}](#${operation.body.toLowerCase()})`
  const required = (schema.required ?? []) as string[]
  return `[${operation.body}](#${operation.body.toLowerCase()}): ${Object.keys(properties).map((name) => code(required.includes(name) ? name : `${name}?`)).join(', ')}`
}

function answerText({ ok }: Operation): string {
  const link = (name: string) => `[${name}](#${name.toLowerCase()})`
  if (ok.status === 204) return '204 without content'
  if ('file' in ok) return '200 with the bytes of the file'
  if ('message' in ok) return '200 with a `message` to show'
  if ('one' in ok) return `${ok.status}, \`data\` is ${link(ok.one)}${ok.nullable ? ' or null' : ''}`
  if ('list' in ok) return `${ok.status}, \`data\` is a list of ${link(ok.list)}${ok.meta ? `, with ${link(ok.meta)} as \`meta\`` : ''}`
  return `200, a page of ${link(ok.page)}${ok.meta ? `, with ${link(ok.meta)} as \`meta\`` : ''}`
}

function operationText(operation: Operation, schemas: Schemas, examples: Examples, screens: Screens): string {
  const { ok, validation, rules, effects, audit } = operation
  const example = examples[operation.id]
  const queries = queryOf(operation).map(({ name, description, type, required }) => [
    code(name), type ? `[${type}](#${type.toLowerCase()})` : 'text', required ? 'yes' : 'no', description,
  ])
  if ('page' in ok && ok.sort.length > 0) {
    queries.push(['`page`, `per_page`', 'number', 'no', 'See “Pages”.'], ['`sort`', 'text', 'no', `${ok.sort.map(code).join(', ')}. Default ${code(ok.defaultSort)}.`])
  }
  const errors = [...errorsOf(operation)]
  const own = errors.filter(([status]) => !BACKEND_ONLY.includes(status))
  const backend = errors.filter(([status]) => BACKEND_ONLY.includes(status)).map(([status]) => status)
  const parts = [
    `#### ${operation.method.toUpperCase()} ${operation.path}`,
    `${operation.summary}`,
    list([
      `**Operation**: ${code(operation.id)}, sent by ${operation.service.map(code).join(', ')}`,
      `**Roles**: ${rolesText(operation)}`,
      `**Record access**: ${operation.matter ?? 'No rule beyond the role.'}`,
      `**Screens**: ${(screens[operation.id] ?? []).map(code).join(', ') || 'None'}`,
      ...(operation.financial ? ['**Idempotency-Key**: required'] : []),
      ...(operation.method === 'get' ? [] : [`**Body**: ${bodyText(operation, schemas)}`]),
      `**Answer**: ${answerText(operation)}`,
    ]),
    queries.length > 0 && table(['Query', 'Type', 'Required', 'Meaning'], queries),
    validation && table(['Field', 'Validation'], Object.entries(validation).map(([field, rule]) => [code(field), rule])),
    rules && `Rules:\n\n${list(rules)}`,
    effects && `Side effects:\n\n${list(effects)}`,
    operation.method !== 'get' && `Activity history: ${sentence(audit === null ? 'the mock records nothing, the backend has to' : (audit ?? 'nothing to record'))}`,
    table(['Error', 'When'], own.map(([status, special]) => [String(status), special ?? sentence(MEANING[status]!)])),
    `Also ${backend.join(', ')}, from the backend only.`,
    example?.request !== undefined && `Request example:\n\n${block(example.request)}`,
    example?.response !== undefined && `Answer example:\n\n${block(example.response)}`,
  ]
  return parts.filter(Boolean).join('\n\n')
}

const moduleText = (module: ContractModule, schemas: Schemas, examples: Examples, screens: Screens) =>
  [`### ${module.title}`, module.description, ...module.operations.map((operation) => operationText(operation, schemas, examples, screens))].join('\n\n')

function schemaText(name: string, schema: Json): string {
  const properties = schema.properties as Record<string, Json> | undefined
  const required = (schema.required ?? []) as string[]
  const note = typeof schema.description === 'string' ? schema.description : ''
  const body = properties
    ? table(['Field', 'Type', 'Always there', 'Note'], Object.entries(properties).map(([field, value]) => [
        code(field), typeText(value), required.includes(field) ? 'yes' : 'no', String(value.description ?? ''),
      ]))
    : [typeText(schema), schema.pattern ? `Pattern ${code(String(schema.pattern))}.` : '', schema.format ? `Format ${code(String(schema.format))}.` : ''].filter(Boolean).join('. ')
  return [`#### ${name}`, note, body].filter(Boolean).join('\n\n')
}

export function permissionMatrix(): string {
  return table(['Permission', ...ROLES], PERMISSIONS.map((permission) => [
    code(permission), ...ROLES.map((role) => (defaultPermissions[role].includes(permission) ? 'yes' : '–')),
  ]))
}

/** The rows of the operations a permission opens, for BACKEND-HANDOFF.md. */
export function actionMatrix(): string {
  const rows = modules.flatMap((module) =>
    module.operations.filter((operation) => operation.method !== 'get' && operation.access !== 'public').map((operation) => {
      const roles = rolesOf(operation)
      return [
        module.title, operation.summary.split('. ')[0]!.replace(/\.$/, ''), operation.access && operation.access !== 'public' ? accessText(operation.access) : 'signed in',
        ...ROLES.map((role) => (roles === 'everyone' || (Array.isArray(roles) && roles.includes(role)) ? 'yes' : '–')),
      ]
    }))
  return table(['Module', 'Action', 'Permission', ...ROLES], rows)
}

export const operationCount = () => modules.reduce((sum, module) => sum + module.operations.length, 0)

/** `general` is contract/general.md, where {{names}} mark the generated parts. */
export function buildMarkdown(general: string, schemas: Schemas, examples: Examples, screens: Screens): string {
  const parts: Record<string, string> = {
    status: table(['Section', 'Endpoints'], modules.map((module) => [module.title, String(module.operations.length)])),
    count: String(operationCount()),
    index: table(['Method', 'Path', 'Purpose'], modules.flatMap((module) =>
      module.operations.map((operation) => [operation.method.toUpperCase(), code(operation.path), operation.summary]))),
    operations: modules.map((module) => moduleText(module, schemas, examples, screens)).join('\n\n'),
    schemas: Object.entries(schemas).toSorted(([a], [b]) => a.localeCompare(b)).map(([name, schema]) => schemaText(name, schema)).join('\n\n'),
  }
  return general.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    const part = parts[name]
    if (part === undefined) throw new Error(`contract/general.md asks for an unknown part: ${name}`)
    return part
  })
}
