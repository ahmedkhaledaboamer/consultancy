import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { QueryView } from '@/components/common/states'
import { Skeleton } from '@/components/ui/skeleton'
import { useFormat } from '@/lib/use-format'
import { cn } from '@/lib/utils'
import { useSummary } from '../hooks'

function Tile({ label, value, note, alert = false }: { label: string; value: string; note: ReactNode; alert?: boolean }) {
  return (
    <div className="flex flex-col gap-1 bg-card p-4">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-xl font-semibold whitespace-nowrap">{value}</dd>
      <dd className={cn('text-sm text-muted-foreground', alert && 'text-destructive')}>{note}</dd>
    </div>
  )
}

const TILES = [0, 1, 2, 3, 4, 5]

export function SummaryTiles() {
  const { t } = useTranslation('dashboard')
  const format = useFormat()
  return (
    <section aria-label={t('title')} className="overflow-hidden rounded-lg border bg-card">
      <QueryView
        query={useSummary()}
        skeleton={
          <div className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3">
            {TILES.map((tile) => (
              <Skeleton key={tile} className="h-20" />
            ))}
          </div>
        }
      >
        {(data) => (
          // The 1px gap over the border colour draws the dividers in both directions.
          <dl className="-m-px flex flex-wrap gap-px bg-border p-px *:min-w-full *:flex-1 sm:*:min-w-[calc(50%-1px)] lg:*:min-w-[calc(33.33%-1px)]">
            {data.active_matters && (
              <Tile
                label={t('kpi.activeMatters')}
                value={format.number(data.active_matters.count)}
                note={t('kpi.activeMattersNote', { count: data.active_matters.opened_recently })}
              />
            )}
            {data.upcoming_hearings && (
              <Tile
                label={t('kpi.hearings')}
                value={format.number(data.upcoming_hearings.count)}
                note={t('kpi.hearingsNote')}
              />
            )}
            {data.open_deadlines && (
              <Tile
                label={t('kpi.deadlines')}
                value={format.number(data.open_deadlines.count)}
                note={t('kpi.deadlinesNote', { count: data.open_deadlines.critical })}
                alert={data.open_deadlines.critical > 0}
              />
            )}
            {data.revenue && (
              <Tile
                label={t('kpi.revenue')}
                value={format.money(data.revenue.amount)}
                note={
                  <>
                    {t('kpi.revenueNote')}
                    {data.revenue.change_percent && (
                      <span className="block">
                        {t('kpi.revenueDelta', { percent: format.percent(data.revenue.change_percent) })}
                      </span>
                    )}
                  </>
                }
              />
            )}
            {data.unbilled_time && (
              <Tile
                label={t('kpi.unbilled')}
                value={format.money(data.unbilled_time.amount)}
                note={t('kpi.unbilledNote', { hours: format.number(data.unbilled_time.hours) })}
              />
            )}
            {data.overdue_invoices && (
              <Tile
                label={t('kpi.overdue')}
                value={format.money(data.overdue_invoices.amount)}
                note={t('kpi.overdueNote', { count: data.overdue_invoices.count })}
                alert={data.overdue_invoices.count > 0}
              />
            )}
          </dl>
        )}
      </QueryView>
    </section>
  )
}
