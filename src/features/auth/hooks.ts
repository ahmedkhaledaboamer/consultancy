import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Permission } from '@/lib/permissions'
import { sessionKey } from '@/lib/query-client'
import { authApi } from './api'
import type { User } from './types'

export function useSession() {
  return useQuery({
    queryKey: sessionKey,
    queryFn: ({ signal }) => authApi.me(signal),
    staleTime: Infinity,
  })
}

/** The signed-in user. Only call it below the route guard. */
export function useUser(): User {
  const { data } = useSession()
  if (!data) throw new Error('useUser was called without a signed-in user')
  return data
}

/** Display only. The API enforces the real permissions. */
export function useCan(): (permission: Permission) => boolean {
  const { data } = useSession()
  return (permission) => data?.permissions.includes(permission) ?? false
}

/** Replaces the user and drops everything the previous user had loaded. */
function useReplaceSession() {
  const client = useQueryClient()
  return (user: User) => {
    client.setQueryData(sessionKey, user)
    client.removeQueries({ predicate: (query) => query.queryKey[0] !== sessionKey[0] })
  }
}

export const useLogin = () => useMutation({ mutationFn: authApi.login })

export function useVerifyTwoFactor() {
  const replaceSession = useReplaceSession()
  return useMutation({ mutationFn: authApi.verifyTwoFactor, onSuccess: replaceSession })
}

export const useForgotPassword = () => useMutation({ mutationFn: authApi.forgotPassword })

export function useLogout() {
  return useMutation({
    mutationFn: authApi.logout,
    // A full page load guarantees no client data stays in memory after signing out.
    onSuccess: () => window.location.assign('/login'),
  })
}

export function useSwitchRole() {
  const replaceSession = useReplaceSession()
  return useMutation({ mutationFn: authApi.switchRole, onSuccess: replaceSession })
}
