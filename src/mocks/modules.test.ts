import type { HttpHandler } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { authApi } from '@/features/auth/api'
import { clientsApi } from '@/features/clients/api'
import { mattersApi } from '@/features/matters/api'
import { env } from '@/lib/env'
import { db, session } from './db'
import { handlers } from './handlers'
import { scenarioHandlers } from './handlers/scenarios'
import { handlersFor, mockModules } from './modules'
import { server } from './server'

const names = (rows: readonly HttpHandler[]) => rows.map((row) => row.info.header).toSorted()

it('gives every handler to exactly one module', () => {
  expect(names([...scenarioHandlers, ...Object.values(mockModules).flat()])).toEqual(names(handlers))
})

it('mocks everything unless a module is named, and refuses unknown names', () => {
  expect(names(handlersFor([]))).toEqual(names(handlers))
  expect(() => handlersFor(['client'])).toThrow(/unknown names: client\. Use: auth, dashboard/)
})

// The parts of node:http that the test needs. The types of the app have no Node in them.
interface NodeServer {
  listen(port: number, host: string, ready: () => void): void
  address(): { port: number }
  close(): void
}
type Listener = (
  request: { method: string; url: string },
  response: { writeHead(status: number, headers?: Record<string, string>): void; end(body?: string): void },
) => void
const { process } = globalThis as unknown as {
  process: { getBuiltinModule(name: 'node:http'): { createServer(listener: Listener): NodeServer } }
}

describe('with the clients module on the real API', () => {
  const mockUrl = env.apiUrl
  const mixed = setupServer(...handlersFor(['clients']))
  const calls: string[] = []
  let user: object | null
  const real = process.getBuiltinModule('node:http').createServer(({ method, url }, response) => {
    calls.push(`${method} ${url}`)
    const send = (status: number, body: object) => {
      response.writeHead(status, { 'Content-Type': 'application/json' })
      response.end(JSON.stringify(body))
    }
    if (url === '/api/v1/auth/me') send(user ? 200 : 401, user ? { data: user } : { message: 'Unauthenticated.' })
    else if (url === '/api/v1/auth/logout') {
      response.writeHead(204)
      response.end()
    } else if (url === '/api/v1/clients') send(200, { data: [{ id: 'real-1' }], meta: { current_page: 1, last_page: 1, per_page: 10, total: 1 } })
    else send(404, { message: 'Not on this server.' })
  })

  beforeAll(async () => {
    server.close()
    await new Promise<void>((ready) => real.listen(0, '127.0.0.1', ready))
    env.apiUrl = `http://127.0.0.1:${real.address().port}/api/v1`
    mixed.listen({ onUnhandledFrame: 'bypass' })
  })
  beforeEach(() => {
    calls.length = 0
    user = null
  })
  afterAll(() => {
    mixed.close()
    real.close()
    env.apiUrl = mockUrl
    server.listen({ onUnhandledFrame: 'error' })
  })

  it('sends clients and the sign-in to the server and answers the rest from the mocks', async () => {
    user = { id: '9001', role: 'accountant', permissions: [] }
    // The mocks do not know this user, so they act for the demo user with the same role.
    await authApi.me()
    expect(session.userId).toBe(db.users.find((row) => row.demo && row.role === 'accountant')!.id)

    expect((await clientsApi.list({})).data).toEqual([{ id: 'real-1' }])
    expect((await mattersApi.list({})).meta.total).toBeGreaterThan(1)
    expect(calls).toEqual(['GET /api/v1/auth/me', 'GET /api/v1/clients'])
  })

  it('ends the session of the mocks together with the real one', async () => {
    user = { id: 'usr_003', role: 'consultant', permissions: [] }
    await authApi.me()
    expect(session.userId).toBe('usr_003')
    await authApi.logout()
    expect(session.userId).toBeNull()

    session.start('usr_003')
    user = null
    await expect(authApi.me()).resolves.toBeNull()
    await expect(mattersApi.list({})).rejects.toMatchObject({ status: 401 })
  })
})
