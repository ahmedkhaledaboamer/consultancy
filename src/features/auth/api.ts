import { api, ApiError, ensureCsrfCookie, type Resource } from '@/lib/api-client'
import type { Role } from '@/lib/permissions'
import type { LoginInput } from './schemas'
import type { LoginChallenge, User } from './types'

export const authApi = {
  /** Resolves to null when nobody is signed in. */
  async me(signal?: AbortSignal): Promise<User | null> {
    try {
      return (await api.get<Resource<User>>('/auth/me', { signal })).data
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return null
      throw error
    }
  },
  async login(input: LoginInput): Promise<LoginChallenge> {
    await ensureCsrfCookie()
    return (await api.post<Resource<LoginChallenge>>('/auth/login', input)).data
  },
  async verifyTwoFactor(input: { challenge_token: string; code: string }): Promise<User> {
    return (await api.post<Resource<User>>('/auth/two-factor', input)).data
  },
  async forgotPassword(input: { email: string }): Promise<string> {
    await ensureCsrfCookie()
    return (await api.post<{ message: string }>('/auth/forgot-password', input)).message
  },
  logout: () => api.post<void>('/auth/logout'),
  /** Demo only: served by the mock API and never by Laravel. */
  async switchRole(role: Role): Promise<User> {
    return (await api.post<Resource<User>>('/demo/switch-role', { role })).data
  },
}
