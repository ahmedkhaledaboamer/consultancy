import i18n from 'i18next'
import { env } from '@/lib/env'

/** `{ data }` envelope of a Laravel API resource. */
export interface Resource<T> {
  data: T
}

export interface PaginationMeta {
  current_page: number
  last_page: number
  per_page: number
  total: number
}

/** `{ data, meta }` envelope of a Laravel paginated collection. */
export interface Paginated<T, M extends object = object> {
  data: T[]
  meta: PaginationMeta & M
}

export type ValidationErrors = Record<string, string[]>

export class ApiError extends Error {
  readonly status: number
  readonly errors: ValidationErrors

  constructor(status: number, message: string, errors: ValidationErrors = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.errors = errors
  }
}

/** Status 0 means the request never reached the server. */
export const NETWORK_ERROR = 0

type QueryParams = Record<string, string | number | boolean | undefined>

interface RequestOptions {
  params?: QueryParams
  body?: unknown
  signal?: AbortSignal
  /** Lets the API recognise a repeated request, so an action with money happens only once. */
  idempotencyKey?: string
}

function readCookie(name: string): string | undefined {
  const match = document.cookie.split('; ').find((c) => c.startsWith(`${name}=`))
  return match ? decodeURIComponent(match.slice(name.length + 1)) : undefined
}

function buildUrl(path: string, params: QueryParams = {}): string {
  const url = new URL(env.apiUrl.replace(/\/$/, '') + path, window.location.origin)
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') url.searchParams.set(key, String(value))
  }
  return url.toString()
}

const sessionEndListeners = new Set<() => void>()

/** Calls back whenever the API says that nobody is signed in, whatever kind of request found out. */
export function onUnauthenticated(listener: () => void): () => void {
  sessionEndListeners.add(listener)
  return () => sessionEndListeners.delete(listener)
}

/** Laravel's answer when the CSRF token is missing or too old. The request was refused before it did anything. */
const CSRF_EXPIRED = 419

async function send(method: string, path: string, options: RequestOptions = {}, isRetry = false): Promise<Response> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Accept-Language': i18n.language,
  }
  // Laravel Sanctum SPA authentication: session cookie plus CSRF header.
  const csrf = readCookie('XSRF-TOKEN')
  if (csrf) headers['X-XSRF-TOKEN'] = csrf
  if (options.idempotencyKey) headers['Idempotency-Key'] = options.idempotencyKey
  const isFile = options.body instanceof Blob
  if (options.body !== undefined) headers['Content-Type'] = isFile ? 'application/octet-stream' : 'application/json'

  let response: Response
  try {
    response = await fetch(buildUrl(path, options.params), {
      method,
      headers,
      credentials: 'include',
      body: options.body === undefined ? undefined : isFile ? (options.body as Blob) : JSON.stringify(options.body),
      signal: options.signal,
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new ApiError(NETWORK_ERROR, 'Network error')
  }

  if (response.status === CSRF_EXPIRED && !isRetry) {
    await ensureCsrfCookie()
    return send(method, path, options, true)
  }
  if (response.status === 401) for (const listener of sessionEndListeners) listener()
  if (!response.ok) {
    const payload: unknown = await response.json().catch(() => null)
    const { message, errors } = (payload ?? {}) as { message?: string; errors?: ValidationErrors }
    throw new ApiError(response.status, message ?? response.statusText, errors)
  }
  return response
}

async function request<T>(method: string, path: string, options?: RequestOptions): Promise<T> {
  const response = await send(method, path, options)
  return response.status === 204 ? (undefined as T) : ((await response.json().catch(() => null)) as T)
}

export const api = {
  get: <T>(path: string, options?: Omit<RequestOptions, 'body'>) => request<T>('GET', path, options),
  post: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'body'>) => request<T>('POST', path, { ...options, body }),
  put: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'body'>) => request<T>('PUT', path, { ...options, body }),
  patch: <T>(path: string, body?: unknown) => request<T>('PATCH', path, { body }),
  delete: <T>(path: string) => request<T>('DELETE', path),
  /** Downloads a file with the same session and error handling as everything else. */
  file: async (path: string, signal?: AbortSignal) => (await send('GET', path, { signal })).blob(),
}

let csrfRequest: Promise<void> | undefined

/** Sanctum needs this once before the first state-changing request, and again when the token expires. */
export function ensureCsrfCookie(): Promise<void> {
  // Requests that fail together share one new token.
  csrfRequest ??= fetchCsrfCookie().finally(() => {
    csrfRequest = undefined
  })
  return csrfRequest
}

async function fetchCsrfCookie(): Promise<void> {
  const url = new URL('/sanctum/csrf-cookie', new URL(env.apiUrl, window.location.origin))
  try {
    await fetch(url, { credentials: 'include' })
  } catch {
    throw new ApiError(NETWORK_ERROR, 'Network error')
  }
}
