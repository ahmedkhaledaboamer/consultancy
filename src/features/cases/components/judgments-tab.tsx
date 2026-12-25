import { GavelIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { DateText } from '@/components/common/date-text'
import { DetailsList } from '@/components/common/details-list'
import { Notice } from '@/components/common/notice'
import { EmptyState, QueryView } from '@/components/common/states'
import { RowsSkeleton, Widget } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { AttachedFileName } from '@/features/advocates/components/attached-file-name'
import { useCan } from '@/features/auth/hooks'
import { useFormat } from '@/lib/use-format'
import { useJudgments } from '../hooks'
import type { CourtCase, Judgment } from '../types'
import { CaseNumber, OutcomeBadge } from './badges'

export function JudgmentsTab({
  courtCase,
  onRecord,
  onReview,
}: {
  courtCase: CourtCase
  onRecord: () => void
  onReview: (judgment: Judgment) => void
}) {
  const { t } = useTranslation('cases')
  const format = useFormat()
  const can = useCan()
  return (
    <Widget
      title={t('judgment.title')}
      action={courtCase.can_record_judgment && (
        <Button variant="outline" onClick={onRecord}>
          <GavelIcon />
          {t('judgment.record')}
        </Button>
      )}
    >
      <QueryView
        query={useJudgments(courtCase.id)}
        skeleton={<RowsSkeleton />}
        isEmpty={(rows) => rows.length === 0}
        empty={<EmptyState title={t('judgment.empty')} />}
      >
        {(rows) => (
          <ul className="divide-y border-t">
            {rows.map((judgment) => (
              <li key={judgment.id} className="grid gap-3 pt-4">
                <div className="flex flex-wrap items-center gap-2 px-4">
                  <h3 className="font-medium">
                    {t(`level.${judgment.level}`)} · <CaseNumber value={judgment.case_number} />
                  </h3>
                  <OutcomeBadge outcome={judgment.outcome} />
                </div>
                {judgment.suggestions.length > 0 && can('deadlines.manage') && (
                  <div className="px-4">
                    <Notice
                      tone="warning"
                      title={t('suggestions.pending', { count: judgment.suggestions.length })}
                      action={<Button size="sm" variant="outline" onClick={() => onReview(judgment)}>{t('suggestions.review')}</Button>}
                    />
                  </div>
                )}
                <DetailsList
                  items={[
                    { label: t('judgment.date'), value: <DateText value={judgment.issued_on} /> },
                    { label: t('judgment.amount'), value: judgment.amount_awarded && format.money(judgment.amount_awarded), ltr: true },
                    { label: t('judgment.summary'), value: <bdi>{format.text(judgment.summary)}</bdi>, wide: true },
                    ...(judgment.document ? [{ label: t('judgment.document'), value: <AttachedFileName file={judgment.document} />, wide: true }] : []),
                  ]}
                />
                <p className="px-4 pb-4 text-sm text-muted-foreground">
                  {t('judgment.recordedBy', { name: format.text(judgment.recorded_by.name) })}
                </p>
              </li>
            ))}
          </ul>
        )}
      </QueryView>
    </Widget>
  )
}
