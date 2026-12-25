import { useCallback } from 'react'
import { useSearchParams } from 'react-router'

/** Filters, sorting and the page number live in the address, so a list can be shared and survives "back". */
export function useListParams<K extends string>(keys: readonly K[]) {
  const [params, setParams] = useSearchParams()
  const filters = Object.fromEntries(keys.map((key) => [key, params.get(key) ?? ''])) as Record<K, string>
  const set = useCallback(
    (changes: Partial<Record<K | 'sort' | 'page', string>>) =>
      setParams(
        (current) => {
          // Any change except turning the page starts again from page one.
          if (!('page' in changes)) current.delete('page')
          for (const [key, value] of Object.entries(changes) as [string, string][]) {
            if (value) current.set(key, value)
            else current.delete(key)
          }
          return current
        },
        { replace: true },
      ),
    [setParams],
  )
  return {
    filters,
    sort: params.get('sort') ?? undefined,
    page: Number(params.get('page')) || 1,
    filtered: keys.some((key) => filters[key] !== ''),
    set,
    reset: () => set(Object.fromEntries(keys.map((key) => [key, ''])) as Parameters<typeof set>[0]),
  }
}
