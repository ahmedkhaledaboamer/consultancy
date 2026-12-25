import { http, HttpResponse } from 'msw'
import { expect, it, vi } from 'vitest'
import { server } from '@/mocks/server'
import { api, ApiError } from './api-client'
import { applyServerErrors } from './form-errors'

it('turns a Laravel 422 response into field errors', async () => {
  server.use(
    http.post('*/api/v1/things', () =>
      HttpResponse.json({ message: 'Invalid.', errors: { name: ['Too short.'], hidden: ['x'] } }, { status: 422 }),
    ),
  )
  const error = await api.post('/things', {}).catch((e: unknown) => e)
  expect(error).toBeInstanceOf(ApiError)
  expect(error).toMatchObject({ status: 422, message: 'Invalid.' })

  const setError = vi.fn()
  expect(applyServerErrors({ setError, getValues: (() => ({ name: '' })) as never }, error)).toBe(true)
  expect(setError).toHaveBeenCalledExactlyOnceWith('name', { type: 'server', message: 'Too short.' }, { shouldFocus: true })
})

it('reports an unreachable server as status 0', async () => {
  server.use(http.get('*/api/v1/things', () => HttpResponse.error()))
  await expect(api.get('/things')).rejects.toMatchObject({ status: 0 })
})
