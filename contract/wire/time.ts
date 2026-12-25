import type { TimeTotals } from '@/features/time/types'

export interface TimeIdsRequest {
  ids: string[]
}

export interface TimeCount {
  count: number
}

/** Added to `meta` of the list. Covers every entry that matches the filters, not only this page. */
export interface TimeListMeta {
  totals: TimeTotals
}
