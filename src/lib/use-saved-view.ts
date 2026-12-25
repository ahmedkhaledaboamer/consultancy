import { useState } from 'react'
import { storage } from './storage'

/** The chosen view of a page is remembered on the device. */
export function useSavedView<V extends string>(key: string, views: readonly V[]) {
  const [view, setView] = useState<V>(() => views.find((v) => v === storage.get(key)) ?? views[0]!)
  const choose = (next: V) => {
    storage.set(key, next)
    setView(next)
  }
  return [view, choose] as const
}
