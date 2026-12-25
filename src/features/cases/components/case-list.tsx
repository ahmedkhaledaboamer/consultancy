import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { DateTimeText } from '@/components/common/date-text'
import { MatterName } from '@/components/common/matter-link'
import { AdvocateName } from '@/features/advocates/components/badges'
import { useFormat } from '@/lib/use-format'
import type { CaseListItem } from '../types'
import { CaseNumber, CaseStatusBadge } from './badges'

/** A short list of cases, for the pages of a matter and an advocate. */
export function CaseList({ cases }: { cases: CaseListItem[] }) {
  const { t } = useTranslation('cases')
  const format = useFormat()
  return (
    <ul className="divide-y border-t">
      {cases.map((row) => (
        <li key={row.id} className="grid gap-x-4 gap-y-1 px-4 py-3 text-sm sm:grid-cols-[1fr_auto]">
          <div className="min-w-0">
            <Link to={`/cases/${row.id}`} className="font-medium underline-offset-4 hover:underline">
              <MatterName matter={row.matter} />
            </Link>
            <p className="text-muted-foreground">
              <CaseNumber value={row.case_number} /> · {format.text(row.court.name)} · {t(`level.${row.level}`)}
            </p>
            <p className="text-muted-foreground">
              {t('list.advocate')}: {row.advocate ? <AdvocateName advocate={row.advocate} /> : t('list.noAdvocate')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:flex-col sm:items-end">
            <CaseStatusBadge status={row.status} />
            {row.next_hearing_at && (
              <p className="text-muted-foreground">{t('list.nextHearing')}: <DateTimeText value={row.next_hearing_at} /></p>
            )}
          </div>
        </li>
      ))}
    </ul>
  )
}
