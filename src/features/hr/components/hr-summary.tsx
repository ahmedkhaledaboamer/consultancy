import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { QueryView } from '@/components/common/states'
import { Skeleton } from '@/components/ui/skeleton'
import { useFormat } from '@/lib/use-format'
import { useHrFigures } from '../use-hr-figures'

export function HrSummaryTiles() {
  const { t } = useTranslation('hr')
  const format = useFormat()
  const { query, figures } = useHrFigures()
  return (
    <section aria-label={t('summary.label')} className="overflow-hidden rounded-lg border bg-card">
      <QueryView query={query} skeleton={<Skeleton className="m-4 h-12" />}>
        {() => (
          <dl className="-m-px flex flex-wrap gap-px bg-border p-px *:min-w-[calc(50%-1px)] *:flex-1 lg:*:min-w-0">
            {figures.map((figure) => (
              <div key={figure.key} className="flex flex-col gap-1 bg-card p-4">
                <dt className="text-sm text-muted-foreground">{figure.label}</dt>
                <dd className="text-lg font-semibold"><Link to={figure.to} aria-label={`${figure.label}: ${format.number(figure.value)}`} className="underline-offset-4 hover:underline">{format.number(figure.value)}</Link></dd>
              </div>
            ))}
          </dl>
        )}
      </QueryView>
    </section>
  )
}
