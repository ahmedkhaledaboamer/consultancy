import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Money } from '@/components/common/money'
import { QueryView } from '@/components/common/states'
import { Skeleton } from '@/components/ui/skeleton'
import { useFormat } from '@/lib/use-format'
import { cn } from '@/lib/utils'
import { useBillingSummary } from '../hooks'

export function BillingSummaryTiles({ matterId }: { matterId?: string }) {
  const { t } = useTranslation('billing')
  const format = useFormat()
  const tile = (label: string, value: ReactNode, note?: string, alert = false) => (
    <div className="flex flex-col gap-1 bg-card p-4">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className={cn('text-lg font-semibold', alert && 'text-destructive')}>{value}</dd>
      {note && <dd className="text-sm text-muted-foreground">{note}</dd>}
    </div>
  )
  return (
    <section aria-label={t('summary.label')} className="overflow-hidden rounded-lg border bg-card">
      <QueryView query={useBillingSummary(matterId)} skeleton={<Skeleton className="m-4 h-14" />}>
        {(data) => (
          // The 1px gap over the border colour draws the dividers in both directions.
          <dl className="-m-px flex flex-wrap gap-px bg-border p-px *:min-w-full *:flex-1 sm:*:min-w-[calc(50%-1px)] xl:*:min-w-0">
            {tile(t('summary.outstanding'), <Money value={data.outstanding} />)}
            {tile(t('summary.overdue'), <Money value={data.overdue} />, undefined, data.overdue !== '0.00')}
            {tile(t('summary.unbilledTime'), <Money value={data.unbilled_time} />, t('summary.hours', { hours: format.number(data.unbilled_hours) }))}
            {tile(t('summary.unbilledExpenses'), <Money value={data.unbilled_expenses} />)}
            {tile(t('summary.invoiced'), <Money value={data.invoiced} />)}
          </dl>
        )}
      </QueryView>
    </section>
  )
}
