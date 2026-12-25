import { LockIcon, LockOpenIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { ActionDialog } from '@/components/common/action-dialog'
import { Note } from '@/components/common/note'
import { ReasonDialog } from '@/components/common/reason-dialog'
import { QueryView } from '@/components/common/states'
import { StatusBadge } from '@/components/common/status-badge'
import { RowsSkeleton, Widget } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { useFormat } from '@/lib/use-format'
import { useClosePeriod, usePeriods, useReopenPeriod } from '../hooks'

export function PeriodsPanel() {
  const { t } = useTranslation('accounting')
  const format = useFormat()
  const query = usePeriods()
  const [step, setStep] = useState<{ kind: 'close' | 'reopen'; month: string }>()
  const closePeriod = useClosePeriod()
  const reopen = useReopenPeriod()
  const month = step ? format.month(step.month, 'long') : ''
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <Note tone="locked">{t('periods.note')}</Note>
      <QueryView query={query} skeleton={<RowsSkeleton />}>
        {(data) => (
          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <Widget
              title={t('tabs.periods')}
              description={data.closed_through ? t('periods.closedThrough', { month: format.month(data.closed_through, 'long') }) : t('periods.allOpen')}
            >
              <ul className="divide-y border-t text-sm">
                {data.periods.map((period) => {
                  const name = format.month(period.month, 'long')
                  return (
                    <li key={period.month} className="flex min-h-12 flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2">
                      <span className="flex-1 basis-32 font-medium">{name}</span>
                      <span className="text-muted-foreground">
                        {t('periods.entries')}: {format.number(period.entries)}
                        {period.drafts > 0 && <> · {t('periods.drafts')}: {format.number(period.drafts)}</>}
                      </span>
                      <StatusBadge tone={period.closed ? 'neutral' : 'success'} icon={period.closed ? LockIcon : LockOpenIcon}>{t(period.closed ? 'periods.closed' : 'periods.open')}</StatusBadge>
                      {period.can.close && <Button variant="outline" size="sm" aria-label={t('periods.closeMonth', { month: name })} onClick={() => setStep({ kind: 'close', month: period.month })}>{t('periods.close')}</Button>}
                      {period.can.reopen && <Button variant="outline" size="sm" aria-label={t('periods.reopenMonth', { month: name })} onClick={() => setStep({ kind: 'reopen', month: period.month })}>{t('periods.reopen')}</Button>}
                    </li>
                  )
                })}
              </ul>
            </Widget>
            <Widget title={t('periods.history')}>
              {data.history.length === 0 ? <p className="px-4 pb-4 text-sm text-muted-foreground">{t('periods.noHistory')}</p> : (
                <ol className="divide-y border-t text-sm">
                  {data.history.map((event) => (
                    <li key={event.id} className="px-4 py-2.5">
                      <p className="font-medium">{t(`periods.event.${event.action}`, { month: format.month(event.month, 'long') })}</p>
                      {event.reason && <p><bdi>{format.text(event.reason)}</bdi></p>}
                      <p className="text-muted-foreground">{format.text(event.by.name)} · {format.dateTimeFull(event.at)}</p>
                    </li>
                  ))}
                </ol>
              )}
            </Widget>
          </div>
        )}
      </QueryView>
      {step?.kind === 'close' && (
        <ActionDialog
          title={t('periods.closeTitle', { month })}
          description={t('periods.closeText')}
          confirm={t('periods.closeMonth', { month })}
          onConfirm={async () => {
            await closePeriod.mutateAsync(step.month)
            toast.success(t('periods.closeDone'))
          }}
          onClose={() => setStep(undefined)}
        />
      )}
      {step?.kind === 'reopen' && (
        <ReasonDialog
          title={t('periods.reopenTitle', { month })}
          description={t('periods.reopenText')}
          submit={t('periods.reopen')}
          onSubmit={async (reason) => {
            await reopen.mutateAsync({ month: step.month, reason })
            toast.success(t('periods.reopenDone'))
          }}
          onClose={() => setStep(undefined)}
        />
      )}
    </div>
  )
}
