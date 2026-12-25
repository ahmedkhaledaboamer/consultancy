import { useMutation } from '@tanstack/react-query'
import { useRef } from 'react'
import { ApiError, NETWORK_ERROR } from '@/lib/api-client'
import { useRefreshData } from '@/lib/use-api-mutation'

/**
 * For every action that moves or bills money. A second click while the first is under way joins it, and
 * the key lets the API recognise a request that is sent again after a lost answer.
 */
export function useFinancialMutation<Input, Output>(mutationFn: (input: Input, idempotencyKey: string) => Promise<Output>) {
  const refresh = useRefreshData()
  const running = useRef<Promise<Output>>(undefined)
  const key = useRef<string>(undefined)
  return useMutation({
    mutationFn: (input: Input) => {
      running.current ??= (async () => {
        key.current ??= crypto.randomUUID()
        try {
          const output = await mutationFn(input, key.current)
          key.current = undefined
          return output
        } catch (error) {
          // Only when it is unclear whether the request arrived does the next attempt carry the same key.
          const unclear = error instanceof ApiError && (error.status === NETWORK_ERROR || error.status >= 500)
          if (!unclear) key.current = undefined
          throw error
        } finally {
          running.current = undefined
        }
      })()
      return running.current
    },
    onSuccess: () => refresh(),
  })
}
