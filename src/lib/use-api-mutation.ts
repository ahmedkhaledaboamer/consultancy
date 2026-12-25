import { useMutation, useQueryClient } from '@tanstack/react-query'
import { sessionKey } from '@/lib/query-client'

/**
 * A change to clients, checks or matters shows up in lists, the dashboard and search, so everything
 * but the session is refreshed. The mutation settles once what is on screen is up to date.
 */
export function useRefreshData() {
  const client = useQueryClient()
  return () => client.invalidateQueries({ predicate: (query) => query.queryKey[0] !== sessionKey[0] })
}

export function useApiMutation<Input, Output>(mutationFn: (input: Input) => Promise<Output>) {
  const refresh = useRefreshData()
  return useMutation({ mutationFn, onSuccess: () => refresh() })
}
