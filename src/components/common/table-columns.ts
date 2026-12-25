import {
  columnVisibilityFeature, metaHelper, rowSortingFeature, tableFeatures, type ColumnDef,
} from '@tanstack/react-table'
import { useState } from 'react'
import { storage } from '@/lib/storage'

export interface ColumnMeta {
  /** Names the column in its header, in the column menu and on phone cards. */
  label: string
  align?: 'end'
}

export const dataTableFeatures = tableFeatures({
  rowSortingFeature,
  columnVisibilityFeature,
  columnMeta: metaHelper<ColumnMeta>(),
})
export type DataColumn<T extends object> = ColumnDef<typeof dataTableFeatures, T> & { id: string; meta: ColumnMeta }

export type Visibility = Record<string, boolean>

/** Remembers which columns the user has hidden. */
export function useColumnVisibility(key: string, initial: Visibility = {}) {
  const [visibility, setVisibility] = useState<Visibility>(() => {
    try {
      return { ...initial, ...(JSON.parse(storage.get(key) ?? '{}') as Visibility) }
    } catch {
      return initial
    }
  })
  const change = (next: Visibility) => {
    storage.set(key, JSON.stringify(next))
    setVisibility(next)
  }
  return [visibility, change] as const
}
