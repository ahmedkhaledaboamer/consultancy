import { useTranslation } from 'react-i18next'
import { DataTable, Pagination } from '@/components/common/data-table'
import type { DataColumn } from '@/components/common/table-columns'
import type { Paginated } from '@/lib/api-client'
import type { MatterListItem } from '../types'

export function MattersTable({
  result,
  columns,
  sort,
  busy,
  onSortChange,
  onPageChange,
}: {
  result: Paginated<MatterListItem>
  columns: DataColumn<MatterListItem>[]
  sort: string
  busy: boolean
  onSortChange: (sort: string) => void
  onPageChange: (page: number) => void
}) {
  const { t } = useTranslation('matters')
  return (
    <>
      <DataTable label={t('title')} columns={columns} rows={result.data} sort={sort} onSortChange={onSortChange} busy={busy} />
      <Pagination meta={result.meta} onPageChange={onPageChange} />
    </>
  )
}
