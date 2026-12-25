import type { UseQueryResult } from '@tanstack/react-query'
import type { PaginationMeta } from '@/lib/api-client'
import { DataTable, Pagination } from './data-table'
import { EmptyState, QueryView } from './states'
import type { DataColumn } from './table-columns'
import { RowsSkeleton } from './widget'

/** One page of a list, with its loading, error, empty and no-permission states. */
export function ServerTable<T extends { id: string }>({
  label,
  query,
  columns,
  sort,
  empty,
  onChange,
}: {
  label: string
  query: UseQueryResult<{ data: T[]; meta: PaginationMeta }>
  columns: DataColumn<T>[]
  sort: string
  empty: string
  onChange: (change: { sort?: string; page?: string }) => void
}) {
  return (
    <QueryView
      query={query}
      skeleton={<div className="pt-4"><RowsSkeleton /></div>}
      isEmpty={(result) => result.data.length === 0}
      empty={<EmptyState title={empty} className="py-12" />}
    >
      {(result) => (
        <>
          <DataTable
            label={label}
            columns={columns}
            rows={result.data}
            sort={sort}
            onSortChange={(next) => onChange({ sort: next })}
            busy={query.isPlaceholderData}
          />
          <Pagination meta={result.meta} onPageChange={(page) => onChange({ page: String(page) })} />
        </>
      )}
    </QueryView>
  )
}
