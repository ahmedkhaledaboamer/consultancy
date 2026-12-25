import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { handlers } from '@/mocks/handlers'
import { scenarioHandlers } from '@/mocks/handlers/scenarios'
import { ROLES } from '@/lib/permissions'
import { session } from '@/mocks/db'
import { allowedRoles, as, examples, isSuccess, operations, seen, send, successOf, type Operation } from './harness'

// openapi.yaml against the mock API. Every address of the mock must be described, every described address must
// exist, and what really comes back must fit. A module adds a file in ./calls with one good request for each operation.

/** Not part of the API: the role switcher of the demo. */
const DEMO_ONLY = ['POST /demo/switch-role']
/** Laravel sends these. The mock never does. */
const FROM_THE_BACKEND = [419, 429, 500]

const calls = import.meta.glob<{ default: () => Promise<void> }>('./calls/*.ts')
const pathParams = ({ path }: Operation) => Object.fromEntries([...path.matchAll(/\{(\w+)\}/g)].map((match) => [match[1]!, 'NOPE']))
const secured = operations.filter((operation) => operation.responses['401'])

beforeEach(() => as('partner'))

it('describes every address of the mock API, and no other', () => {
  const mocked = handlers
    .filter((handler) => !(scenarioHandlers as unknown[]).includes(handler))
    .map(({ info }) => {
      const { method, path } = info as unknown as { method: string; path: string }
      return `${method} ${path.replace(/^\*(\/api\/v1)?/, '').replace(/:(\w+)/g, '{$1}')}`
    })
    .filter((name) => !DEMO_ONLY.includes(name))
  const shape = (name: string) => name.replace(/\{\w+\}/g, '{}')
  expect(operations.map(({ method, path }) => shape(`${method} ${path}`)).toSorted()).toEqual(mocked.map(shape).toSorted())
})

describe('good requests', () => {
  it.each(Object.keys(calls))('%s', async (file) => {
    await (await calls[file]!()).default()
  })
})

describe('refusals', () => {
  it('without a session', async () => {
    session.end()
    for (const operation of secured) await send(operation.operationId, { path: pathParams(operation), status: 401 })
  })

  it.each(ROLES)('for what the role %s may not do', async (role) => {
    as(role)
    for (const operation of secured.filter((row) => !allowedRoles(row).includes(role))) {
      await send(operation.operationId, { path: pathParams(operation), body: operation.requestBody && {}, status: 403 })
    }
  })

  it.each(ROLES)('never for what the role %s may do, but for records that do not exist', async (role) => {
    as(role)
    for (const operation of secured.filter((row) => allowedRoles(row).includes(role) && row.path.includes('{') && row.responses['404'])) {
      await send(operation.operationId, { path: pathParams(operation), body: operation.requestBody && {}, status: 404 })
    }
  })

  it('of empty forms', async () => {
    for (const operation of operations.filter((row) => row.requestBody && row.responses['422'] && !row.responses['404'])) {
      const allowed = allowedRoles(operation)
      as(allowed.includes('partner') ? 'partner' : allowed[0]!)
      await send(operation.operationId, { body: {}, status: 422 })
    }
  })
})

it('has seen every answer that the document promises', () => {
  const missing = operations.flatMap((operation) => {
    const found = seen.get(operation.operationId) ?? new Set()
    return Object.keys(operation.responses).map(Number)
      .filter((status) => !FROM_THE_BACKEND.includes(status) && !found.has(status))
      .map((status) => `${operation.operationId} ${status}${status === successOf(operation) || isSuccess(status) ? ' (success)' : ''}`)
  })
  expect(missing).toEqual([])
})

// npm run contract:record keeps the first good answer of each operation as the example in the documents.
afterAll(() => {
  if (import.meta.env.VITE_CONTRACT_RECORD !== 'true') return
  const { process } = globalThis as unknown as { process: { getBuiltinModule: (name: string) => { writeFileSync: (file: string, text: string) => void } } }
  const sorted = Object.fromEntries(Object.entries(examples).toSorted(([a], [b]) => a.localeCompare(b)))
  process.getBuiltinModule('node:fs').writeFileSync('contract/examples.json', `${JSON.stringify(sorted, null, 2)}\n`)
})
