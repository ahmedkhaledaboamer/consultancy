import { CheckIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useDateText } from '@/lib/use-date-text'
import { useFormat } from '@/lib/use-format'
import { cn } from '@/lib/utils'
import type { CaseLevelRow } from '../types'
import { CaseNumber, CaseStatusBadge, OutcomeBadge } from './badges'

/** The court levels of one dispute, joined by a line. It runs down on phones and across on wider screens. */
export function LevelTimeline({ levels }: { levels: CaseLevelRow[] }) {
  const { t } = useTranslation('cases')
  const format = useFormat()
  const text = useDateText()
  return (
    <ol className="grid px-4 pb-4 sm:auto-cols-fr sm:grid-flow-col">
      {levels.map((row, i) => (
        <li
          key={row.level}
          aria-current={row.current ? 'step' : undefined}
          className="relative ps-9 pb-5 text-sm last:pb-0 sm:ps-0 sm:pe-4 sm:pt-9 sm:pb-0"
        >
          {i < levels.length - 1 && (
            <span aria-hidden className="absolute start-3 top-6 bottom-0 w-px bg-input sm:start-6 sm:end-0 sm:top-3 sm:bottom-auto sm:h-px sm:w-auto" />
          )}
          <span
            aria-hidden
            className={cn(
              'absolute start-0 top-0 flex size-6 items-center justify-center rounded-full border text-xs font-medium',
              row.current ? 'border-primary bg-primary text-primary-foreground' : 'border-input bg-card text-muted-foreground',
            )}
          >
            {row.judgment ? <CheckIcon className="size-3.5" /> : i + 1}
          </span>
          <p className="font-medium">
            {t(`level.${row.level}`)}
            {row.current && <span className="ms-2 text-xs font-normal text-muted-foreground">{t('overview.current')}</span>}
          </p>
          <p><CaseNumber value={row.case_number} /></p>
          <p className="text-muted-foreground">
            {format.text(row.court.name)}
            {row.circuit && <span className="block">{format.text(row.circuit.name)}</span>}
          </p>
          {row.filed_on && <p className="text-muted-foreground">{t('overview.filedOn')}: {text.date(row.filed_on)}</p>}
          {row.judgment && <p className="text-muted-foreground">{t('overview.judgedOn', { date: text.date(row.judgment.issued_on) })}</p>}
          <p className="mt-1.5 flex flex-wrap gap-1.5">
            <CaseStatusBadge status={row.status} />
            {row.judgment && <OutcomeBadge outcome={row.judgment.outcome} />}
          </p>
        </li>
      ))}
    </ol>
  )
}
