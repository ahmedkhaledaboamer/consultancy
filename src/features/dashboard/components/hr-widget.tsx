import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { QueryView } from '@/components/common/states'
import { RowsSkeleton, Widget } from '@/components/common/widget'
import { useHrFigures } from '@/features/hr/use-hr-figures'
import { useFormat } from '@/lib/use-format'
import { ViewAll } from './hearings-widget'

/** For the people who look after the staff or decide on leave. Never a salary. */
export function HrWidget() {
  const { t } = useTranslation('hr')
  const format = useFormat()
  const { query, figures } = useHrFigures()
  return (
    <Widget title={t('title')} action={<ViewAll to="/hr" label={t('title')} />}>
      <QueryView query={query} skeleton={<RowsSkeleton />}>
        {() => (
          <ul className="divide-y border-t text-sm">
            {figures.map((figure) => (
              <li key={figure.key} className="flex items-center justify-between gap-4 px-4 py-2.5">
                <Link to={figure.to} className="text-primary underline-offset-4 hover:underline">{figure.label}</Link>
                <span className="font-semibold tabular-nums">{format.number(figure.value)}</span>
              </li>
            ))}
          </ul>
        )}
      </QueryView>
    </Widget>
  )
}
