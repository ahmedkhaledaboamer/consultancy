import { useState } from 'react'
import { useListParams } from './use-list-params'

/**
 * Filters, sorting and page of a list. On its own page they live in the address. Inside a tab of
 * another record, where the address belongs to that record, they last while the tab is open.
 */
export function useList<K extends string>(keys: readonly K[], embedded = false): ReturnType<typeof useListParams<K>> {
  const inAddress = useListParams(keys)
  const [params, setParams] = useState<Partial<Record<string, string>>>({})
  const set = (changes: Partial<Record<K | 'sort' | 'page', string>>) =>
    setParams((current) => ({ ...current, page: undefined, ...changes }))
  if (!embedded) return inAddress
  return {
    filters: Object.fromEntries(keys.map((key) => [key, params[key] ?? ''])) as Record<K, string>,
    sort: params.sort || undefined,
    page: Number(params.page) || 1,
    filtered: keys.some((key) => Boolean(params[key])),
    set,
    reset: () => set(Object.fromEntries(keys.map((key) => [key, ''])) as Parameters<typeof set>[0]),
  }
}
