import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { session } from '@/mocks/db'
import { server } from '@/mocks/server'
import { renderApp } from '@/test/render-app'
import { api } from './api-client'

const signIn = async (role: string) => {
  const user = userEvent.setup()
  await user.click(await screen.findByRole('button', { name: role }))
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
  await user.type(await screen.findByLabelText('Verification code'), '123456')
  await user.click(screen.getByRole('button', { name: 'Verify' }))
}

describe('when the CSRF token expires (419)', () => {
  /** A server that only accepts the newest token, like Laravel after its session was renewed. */
  function csrfServer() {
    const seen: { tokens: number; accepted: unknown[]; keys: (string | null)[] } = { tokens: 0, accepted: [], keys: [] }
    server.use(
      http.get('*/sanctum/csrf-cookie', () => {
        seen.tokens += 1
        document.cookie = `XSRF-TOKEN=fresh-${seen.tokens}; path=/`
        return new HttpResponse(null, { status: 204 })
      }),
      http.post('*/api/v1/things', async ({ request }) => {
        seen.keys.push(request.headers.get('Idempotency-Key'))
        if (!request.headers.get('X-XSRF-TOKEN')?.startsWith('fresh')) {
          return HttpResponse.json({ message: 'CSRF token mismatch.' }, { status: 419 })
        }
        seen.accepted.push(await request.json())
        return HttpResponse.json({ data: { id: '1' } }, { status: 201 })
      }),
    )
    return seen
  }
  const forget = () => {
    document.cookie = 'XSRF-TOKEN=; path=/; max-age=0'
  }
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=stale; path=/'
  })
  afterEach(forget)

  it('gets a new token and sends the same request once more', async () => {
    const seen = csrfServer()
    await expect(api.post('/things', { amount: '10.00' }, { idempotencyKey: 'k-1' })).resolves.toEqual({ data: { id: '1' } })
    expect(seen).toEqual({ tokens: 1, accepted: [{ amount: '10.00' }], keys: ['k-1', 'k-1'] })
  })

  it('shares one new token between requests that fail together', async () => {
    const seen = csrfServer()
    await Promise.all([api.post('/things', { n: 1 }), api.post('/things', { n: 2 })])
    expect(seen.tokens).toBe(1)
    expect(seen.accepted).toHaveLength(2)
  })

  it('gives up after the second refusal', async () => {
    let attempts = 0
    server.use(
      http.post('*/api/v1/things', () => {
        attempts += 1
        return HttpResponse.json({ message: 'CSRF token mismatch.' }, { status: 419 })
      }),
    )
    await expect(api.post('/things', {})).rejects.toMatchObject({ status: 419 })
    expect(attempts).toBe(2)
  })
})

describe('when the session expires (401)', () => {
  it('goes to the login page and returns the same person to their page', async () => {
    const router = renderApp('/clients?search=harbour', 'partner')
    await screen.findByRole('heading', { name: 'Clients' })
    session.end()
    // Any request finds out, also one that is neither a query nor a mutation.
    await expect(api.get('/clients')).rejects.toMatchObject({ status: 401 })
    expect(await screen.findByText(/Your session has ended/)).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')

    await signIn('Partner')
    await screen.findByRole('heading', { name: 'Clients' })
    expect(router.state.location.pathname + router.state.location.search).toBe('/clients?search=harbour')
  })

  it('also leaves a form with unsaved changes when saving is refused', async () => {
    const user = userEvent.setup()
    const router = renderApp('/clients/CL-1010/edit', 'partner')
    await user.type(await screen.findByLabelText(/Name in English/), ' LLC')
    session.end()
    await user.click(screen.getByRole('button', { name: /Save/ }))
    await screen.findByText(/Your session has ended/)
    expect(router.state.location.pathname).toBe('/login')
  })

  it('shows somebody else nothing of the person before', async () => {
    const router = renderApp('/client-funds/CL-1002', 'partner')
    await screen.findByRole('heading', { level: 1 })
    session.end()
    await expect(api.get('/clients')).rejects.toMatchObject({ status: 401 })
    await screen.findByText(/Your session has ended/)

    await signIn('Legal consultant')
    await screen.findByRole('heading', { name: 'Dashboard' })
    await waitFor(() => expect(router.state.location.pathname).toBe('/dashboard'))
  })
})
