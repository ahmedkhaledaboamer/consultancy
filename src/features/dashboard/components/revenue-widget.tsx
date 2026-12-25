import { ChartColumnIcon, TableIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { EmptyState, QueryView } from '@/components/common/states'
import { Widget } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useFormat } from '@/lib/use-format'
import { useRevenue } from '../hooks'
import type { RevenueMonth } from '../types'

const SERIES = [
  { key: 'billed', color: 'var(--chart-1)' },
  { key: 'collected', color: 'var(--chart-2)' },
] as const

const TICK = { fill: 'var(--muted-foreground)', fontSize: 12 }

export function RevenueWidget({ className }: { className?: string }) {
  const { t } = useTranslation('dashboard')
  const [asTable, setAsTable] = useState(false)
  const query = useRevenue()
  return (
    <Widget
      title={t('revenue.title')}
      description={t('revenue.description')}
      className={className}
      action={
        <Button variant="ghost" size="sm" onClick={() => setAsTable(!asTable)}>
          {asTable ? <ChartColumnIcon /> : <TableIcon />}
          {t(asTable ? 'revenue.showChart' : 'revenue.showTable')}
        </Button>
      }
    >
      <QueryView
        query={query}
        skeleton={<Skeleton className="mx-4 mb-4 h-72" />}
        isEmpty={(rows) => rows.length === 0}
        empty={<EmptyState title={t('revenue.empty')} />}
      >
        {(rows) => (asTable ? <RevenueTable rows={rows} /> : <RevenueChart rows={rows} />)}
      </QueryView>
    </Widget>
  )
}

function RevenueChart({ rows }: { rows: RevenueMonth[] }) {
  const { t } = useTranslation('dashboard')
  const format = useFormat()
  // Numbers here only size the columns. Every amount shown as text uses the API string.
  const points = rows.map((row) => ({
    month: row.month,
    billed: Number(row.billed),
    collected: Number(row.collected),
  }))
  const byMonth = new Map(rows.map((row) => [row.month, row]))

  return (
    <div className="px-4 pb-4">
      <ul className="mb-2 flex gap-4 text-sm">
        {SERIES.map((series) => (
          <li key={series.key} className="flex items-center gap-1.5">
            <span aria-hidden className="size-2.5 rounded-xs" style={{ background: series.color }} />
            {t(`revenue.${series.key}`)}
          </li>
        ))}
      </ul>
      {/* SVG coordinates are always left to right; Arabic is mirrored with "reversed". */}
      <div dir="ltr" role="img" aria-label={t('revenue.chartLabel')} className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={points} barGap={2} barCategoryGap="24%" margin={{ top: 8, right: 0, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="month"
              reversed={format.isRtl}
              tickFormatter={(month: string) => format.month(month)}
              tick={TICK}
              tickLine={false}
              axisLine={{ stroke: 'var(--border)' }}
              minTickGap={4}
            />
            <YAxis
              orientation={format.isRtl ? 'right' : 'left'}
              tickFormatter={(value: number) => format.compact(value)}
              tick={TICK}
              tickLine={false}
              axisLine={false}
              width={60}
            />
            <Tooltip
              cursor={{ fill: 'var(--muted)', stroke: 'none' }}
              isAnimationActive={false}
              content={({ active, label }) => {
                const row = active ? byMonth.get(String(label)) : undefined
                if (!row) return null
                return (
                  <div
                    dir={format.isRtl ? 'rtl' : 'ltr'}
                    className="rounded-md border bg-popover px-3 py-2 text-sm text-popover-foreground shadow-md"
                  >
                    <p className="mb-1 font-medium">{format.month(row.month, 'long')}</p>
                    {SERIES.map((series) => (
                      <p key={series.key} className="flex items-center gap-2">
                        <span aria-hidden className="size-2.5 rounded-xs" style={{ background: series.color }} />
                        {t(`revenue.${series.key}`)}
                        <span className="ms-auto ps-4 tabular-nums">{format.money(row[series.key])}</span>
                      </p>
                    ))}
                  </div>
                )
              }}
            />
            {SERIES.map((series) => (
              <Bar
                key={series.key}
                dataKey={series.key}
                fill={series.color}
                radius={[4, 4, 0, 0]}
                maxBarSize={24}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

function RevenueTable({ rows }: { rows: RevenueMonth[] }) {
  const { t } = useTranslation('dashboard')
  const format = useFormat()
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="ps-4">{t('revenue.month')}</TableHead>
          <TableHead className="text-end">{t('revenue.billed')}</TableHead>
          <TableHead className="pe-4 text-end">{t('revenue.collected')}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.month}>
            <TableCell className="ps-4">{format.month(row.month, 'long')}</TableCell>
            <TableCell className="text-end tabular-nums">{format.money(row.billed)}</TableCell>
            <TableCell className="pe-4 text-end tabular-nums">{format.money(row.collected)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
