import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { DateText } from '@/components/common/date-text'
import { MatterName } from '@/components/common/matter-link'
import { CaseNumber } from '@/features/cases/components/badges'
import { useFormat } from '@/lib/use-format'
import type { DeadlineListItem } from '../types'
import { DaysText, UrgencyBadge, VerificationBadge } from './badges'

/** A short list of deadlines, for the dashboard and the pages of a matter and a case. */
export function DeadlineList({ deadlines, showMatter = false }: { deadlines: DeadlineListItem[]; showMatter?: boolean }) {
  const { t } = useTranslation('deadlines')
  const format = useFormat()
  return (
    <ul className="divide-y border-t">
      {deadlines.map((deadline) => (
        <li key={deadline.id} className="grid gap-x-4 gap-y-1 px-4 py-3 text-sm sm:grid-cols-[1fr_auto]">
          <div className="min-w-0">
            <Link to={`/deadlines/${deadline.id}`} className="text-base font-medium underline-offset-4 hover:underline">
              {format.text(deadline.title)}
            </Link>
            <p className="text-muted-foreground">
              {showMatter ? <MatterName matter={deadline.matter} /> : <CaseNumber value={deadline.case.case_number} />}
            </p>
          </div>
          <div className="sm:text-end">
            <p className="font-medium"><DaysText days={deadline.days_remaining} /></p>
            <DateText value={deadline.due_on} className="text-muted-foreground" />
          </div>
          <div className="flex flex-wrap items-center gap-1.5 sm:col-span-2">
            <UrgencyBadge deadline={deadline} />
            <VerificationBadge verification={deadline.verification} />
            {!showMatter && (
              <span className="text-muted-foreground">{t('list.responsible')}: {format.text(deadline.responsible.name)}</span>
            )}
          </div>
        </li>
      ))}
    </ul>
  )
}
