import { useTable } from '@tanstack/react-table'
import { ArrowDownIcon, ArrowUpIcon, ChevronLeftIcon, ChevronRightIcon, ChevronsUpDownIcon, Columns3Icon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuLabel, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { PaginationMeta } from '@/lib/api-client'
import { useFormat } from '@/lib/use-format'
import { cn } from '@/lib/utils'
import { dataTableFeatures, type ColumnMeta, type DataColumn, type Visibility } from './table-columns'

export function ColumnMenu<T extends object>({
  columns,
  visibility,
  onChange,
}: {
  columns: DataColumn<T>[]
  visibility: Visibility
  onChange: (visibility: Visibility) => void
}) {
  const { t } = useTranslation()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline">
          <Columns3Icon />
          {t('table.columns')}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuLabel>{t('table.columnsHint')}</DropdownMenuLabel>
        {columns
          .filter((column) => column.enableHiding !== false)
          .map((column) => (
            <DropdownMenuCheckboxItem
              key={column.id}
              checked={visibility[column.id] ?? true}
              onCheckedChange={(checked) => onChange({ ...visibility, [column.id]: checked })}
              // Keeps the menu open, so several columns can be changed in one go.
              onSelect={(event) => event.preventDefault()}
            >
              {column.meta.label}
            </DropdownMenuCheckboxItem>
          ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const SORT_ICONS = { asc: ArrowUpIcon, desc: ArrowDownIcon, none: ChevronsUpDownIcon }

/** A table whose sorting and paging happen on the server. On phones every row becomes a card. */
export function DataTable<T extends { id: string }>({
  label,
  columns,
  rows,
  sort,
  onSortChange,
  visibility,
  busy = false,
}: {
  label: string
  columns: DataColumn<T>[]
  rows: T[]
  /** Field name, with a leading minus for descending. */
  sort: string
  onSortChange?: (sort: string) => void
  visibility?: Visibility
  busy?: boolean
}) {
  const table = useTable({
    features: dataTableFeatures,
    columns,
    data: rows,
    getRowId: (row) => row.id,
    manualSorting: true,
    state: {
      sorting: [{ id: sort.replace(/^-/, ''), desc: sort.startsWith('-') }],
      columnVisibility: visibility ?? {},
    },
  })
  return (
    <Table aria-label={label} aria-busy={busy} className={cn('cards-on-mobile', busy && 'opacity-60')}>
      <TableHeader>
        {table.getHeaderGroups().map((group) => (
          <TableRow key={group.id} className="hover:bg-transparent">
            {group.headers.map((header) => {
              const meta = header.column.columnDef.meta as ColumnMeta
              const sorted = header.column.getIsSorted() || 'none'
              const Icon = SORT_ICONS[sorted]
              const { id } = header.column
              return (
                <TableHead
                  key={header.id}
                  scope="col"
                  aria-sort={sorted === 'none' ? undefined : sorted === 'asc' ? 'ascending' : 'descending'}
                  className={cn('text-muted-foreground first:ps-4 last:pe-4', meta.align === 'end' && 'text-end')}
                >
                  {header.column.columnDef.enableSorting ? (
                    <button
                      type="button"
                      onClick={() => onSortChange?.(sort === id ? `-${id}` : id)}
                      className="-mx-1.5 inline-flex items-center gap-1 rounded-md px-1.5 py-1 outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {meta.label}
                      <Icon aria-hidden className="size-3.5" />
                    </button>
                  ) : (
                    meta.label
                  )}
                </TableHead>
              )
            })}
          </TableRow>
        ))}
      </TableHeader>
      <TableBody>
        {table.getRowModel().rows.map((row) => (
          <TableRow key={row.id}>
            {row.getVisibleCells().map((cell) => {
              const meta = cell.column.columnDef.meta as ColumnMeta
              return (
                <TableCell
                  key={cell.id}
                  data-label={meta.label}
                  className={cn('py-2.5 first:ps-4 last:pe-4', meta.align === 'end' && 'text-end tabular-nums')}
                >
                  <table.FlexRender cell={cell} />
                </TableCell>
              )
            })}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

export function Pagination({ meta, onPageChange }: { meta: PaginationMeta; onPageChange: (page: number) => void }) {
  const { t } = useTranslation()
  const format = useFormat()
  const from = (meta.current_page - 1) * meta.per_page + 1
  return (
    <nav aria-label={t('table.pagination')} className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2.5 text-sm">
      <p role="status" className="text-muted-foreground">
        {t('table.range', {
          from: format.number(from),
          to: format.number(Math.min(meta.total, from + meta.per_page - 1)),
          total: format.number(meta.total),
        })}
      </p>
      <div className="flex items-center gap-1.5">
        <Button
          variant="outline"
          size="icon"
          aria-label={t('table.previous')}
          disabled={meta.current_page <= 1}
          onClick={() => onPageChange(meta.current_page - 1)}
        >
          <ChevronLeftIcon className="rtl:-scale-x-100" />
        </Button>
        <span className="px-1 tabular-nums">
          {t('table.page', { page: format.number(meta.current_page), pages: format.number(meta.last_page) })}
        </span>
        <Button
          variant="outline"
          size="icon"
          aria-label={t('table.next')}
          disabled={meta.current_page >= meta.last_page}
          onClick={() => onPageChange(meta.current_page + 1)}
        >
          <ChevronRightIcon className="rtl:-scale-x-100" />
        </Button>
      </div>
    </nav>
  )
}
