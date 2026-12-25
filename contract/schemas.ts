import type { Json, Schemas } from './openapi'
import type { ContractModule } from './types'

/** What the frontend's own names for strings mean. */
const ALIASES: Schemas = {
  Money: { type: 'string', pattern: String.raw`^-?\d+\.\d{2}$`, description: 'AED as a decimal string, such as "1250.00". Never a number.' },
  IsoDate: { type: 'string', format: 'date', description: 'A day in Dubai, `YYYY-MM-DD`.' },
  IsoDateTime: { type: 'string', format: 'date-time', description: 'ISO 8601 with offset, such as "2026-03-05T09:30:00+04:00".' },
}

/** Not types of a module, but part of every answer. */
export const COMMON: Schemas = {
  Message: { type: 'object', description: 'A text to show, in the language of the request.', properties: { message: { type: 'string' } }, required: ['message'], additionalProperties: false },
  ValidationError: {
    type: 'object', description: 'Laravel’s answer to a request that is not valid. A few business rules send only the message.',
    properties: {
      message: { type: 'string', description: 'The first of the errors.' },
      errors: {
        type: 'object', description: 'By field. Items of a list as `lines.0.quantity`.',
        additionalProperties: { type: 'array', items: { type: 'string' }, minItems: 1 },
      },
    },
    required: ['message'], additionalProperties: false,
  },
  PaginationMeta: {
    type: 'object', description: 'Where a page stands in its list.',
    properties: { current_page: { type: 'integer' }, last_page: { type: 'integer' }, per_page: { type: 'integer' }, total: { type: 'integer' } },
    required: ['current_page', 'last_page', 'per_page', 'total'], additionalProperties: false,
  },
}

/** Every type that the operations of a module name. */
export function typesOf(module: ContractModule): string[] {
  const names = module.operations.flatMap(({ body, ok, query }) => [
    ...(body && body !== 'binary' ? [body] : []),
    ...('one' in ok ? [ok.one] : 'list' in ok ? [ok.list] : 'page' in ok ? [ok.page] : []),
    ...('meta' in ok && ok.meta ? [ok.meta] : []),
    ...Object.values(query ?? {}).flatMap((text) => /^(\w+)\|/.exec(text)?.[1] ?? []),
  ])
  return [...new Set(names)]
}

const isPlain = (name: string) => /^[\w.-]+$/.test(name)

/** Points references at the components. A helper type without a name of its own, such as `Omit<…>`, is written out in place. */
function rewrite(value: unknown, rename: (name: string) => string, definitions: Schemas): unknown {
  if (Array.isArray(value)) return value.map((item) => rewrite(item, rename, definitions))
  if (!value || typeof value !== 'object') return value
  if ('$ref' in value) {
    const { $ref, ...rest } = value as Json
    const name = decodeURIComponent(String($ref).replace('#/definitions/', ''))
    const target = rename(name)
    return isPlain(target)
      ? { ...rest, $ref: `#/components/schemas/${target}` }
      : { ...(rewrite(definitions[name], rename, definitions) as Json), ...rest }
  }
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, rewrite(item, rename, definitions)]))
}

/** Joins the types of all modules. One name with two meanings is an error, to be solved with `rename`. */
export function joinSchemas(generated: { module: ContractModule; definitions: Schemas }[]): Schemas {
  const schemas: Schemas = { ...COMMON }
  for (const { module, definitions } of generated) {
    const rename = (name: string) => module.rename?.[name] ?? name
    for (const [name, definition] of Object.entries(definitions)) {
      const target = rename(name)
      if (!isPlain(target)) continue
      const schema = ALIASES[target] ?? (rewrite(definition, rename, definitions) as Json)
      if (schemas[target] && JSON.stringify(schemas[target]) !== JSON.stringify(schema)) {
        throw new Error(`${module.name}: "${target}" already means something else. Add it to "rename".\n${JSON.stringify(schemas[target])}\n${JSON.stringify(schema)}`)
      }
      schemas[target] = schema
    }
    // What a list adds to `meta` comes on top of the usual fields.
    for (const { ok } of module.operations) {
      if (!('page' in ok) || !ok.meta) continue
      const [base, extra] = [COMMON.PaginationMeta!, schemas[ok.meta]!]
      schemas[ok.meta] = {
        ...extra, properties: { ...(base.properties as Json), ...(extra.properties as Json) },
        required: [...(base.required as string[]), ...(extra.required as string[])],
      }
    }
  }
  return Object.fromEntries(Object.entries(schemas).toSorted(([a], [b]) => a.localeCompare(b)))
}
