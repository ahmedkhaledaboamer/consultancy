import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { DateText, TimeRange } from '@/components/common/date-text'
import { MatterName } from '@/components/common/matter-link'
import { AdvocateName } from '@/features/advocates/components/badges'
import { CaseNumber } from '@/features/cases/components/badges'
import { useDateText } from '@/lib/use-date-text'
import { useFormat } from '@/lib/use-format'
import type { HearingListItem } from '../types'
import { HearingStateBadge } from './state-badge'

/** Hearings one under the other. A list that is already grouped by day leaves the date out. */
export function HearingList({ hearings, dates = true }: { hearings: HearingListItem[]; dates?: boolean }) {
  const { t } = useTranslation('hearings')
  const format = useFormat()
  const text = useDateText()
  return (
    <ul className="divide-y border-t">
      {hearings.map((hearing) => (
        <li key={hearing.id} className="grid gap-x-4 gap-y-1 px-4 py-3 text-sm sm:grid-cols-[1fr_auto]">
          <div className="min-w-0">
            <Link to={`/hearings/${hearing.id}`} className="font-medium underline-offset-4 hover:underline">
              <MatterName matter={hearing.matter} />
            </Link>
            <p className="text-muted-foreground">
              {format.text(hearing.type.name)} · {format.text(hearing.court.name)}
              {hearing.room && <> · <span className="whitespace-nowrap">{t('fields.room')} <bdi>{hearing.room}</bdi></span></>}
            </p>
            <p className="text-muted-foreground">
              <CaseNumber value={hearing.case.case_number} />
              {hearing.advocate && <> · {t('fields.advocate')}: <AdvocateName advocate={hearing.advocate} /></>}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 sm:flex-col sm:items-end">
            <p className="font-medium">
              {dates && <>{text.weekday(hearing.starts_at)} <DateText value={hearing.starts_at} /> </>}
              <TimeRange start={hearing.starts_at} end={hearing.ends_at} />
            </p>
            <HearingStateBadge state={hearing.state} />
          </div>
        </li>
      ))}
    </ul>
  )
}
