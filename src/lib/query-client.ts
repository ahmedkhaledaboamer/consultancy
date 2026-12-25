import { QueryClient } from '@tanstack/react-query'
import { ApiError } from '@/lib/api-client'

export const sessionKey = ['session'] as const
/** The id of the user whose session ended, so only they return to the page they were on. */
export const endedSessionKey = ['session', 'ended'] as const

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: (count, error) =>
          count < 1 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
        retryDelay: 500,
      },
    },
  })
}

/**
 * The session ended on the server. Clearing it makes the route guard show the login page, and nothing that
 * was loaded stays in memory for the next person at this computer.
 */
export function endSession(client: QueryClient): void {
  const user = client.getQueryData<{ id: string } | null>(sessionKey)
  if (!user) return
  client.setQueryData(endedSessionKey, user.id)
  client.setQueryData(sessionKey, null)
  client.removeQueries({ predicate: (query) => query.queryKey[0] !== sessionKey[0] })
}
