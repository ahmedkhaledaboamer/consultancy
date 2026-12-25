import { BadgeCheckIcon, CalendarCogIcon, CheckIcon, UserRoundPenIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/common/confirm-dialog'
import { DateText, DateTimeText } from '@/components/common/date-text'
import { DetailsList } from '@/components/common/details-list'
import { MatterLink } from '@/components/common/matter-link'
import { Notice } from '@/components/common/notice'
import { QueryView } from '@/components/common/states'
import { RowsSkeleton, Widget } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { AttachedFileName } from '@/features/advocates/components/attached-file-name'
import { CaseLink } from '@/features/cases/components/badges'
import { useDateText } from '@/lib/use-date-text'
import { useApiErrorMessage } from '@/lib/use-form-errors'
import { useFormat } from '@/lib/use-format'
import { DaysText, UrgencyBadge, VerificationBadge } from '../components/badges'
import { ChangeDatesDialog, CompleteDialog, ReassignDialog } from '../components/deadline-dialogs'
import { useDeadline, useVerifyDeadline } from '../hooks'
import type { Deadline, DeadlineEvent } from '../types'

export function DeadlinePage() {
  const id = useParams().id!
  return (
    <QueryView page query={useDeadline(id)} skeleton={<RowsSkeleton />}>
      {(deadline) => <DeadlineView key={deadline.id} deadline={deadline} />}
    </QueryView>
  )
}

type OpenDialog = 'verify' | 'dates' | 'reassign' | 'complete'

function DeadlineView({ deadline }: { deadline: Deadline }) {
  const { t } = useTranslation('deadlines')
  const format = useFormat()
  const text = useDateText()
  const errorMessage = useApiErrorMessage()
  const verify = useVerifyDeadline(deadline.id)
  const [dialog, setDialog] = useState<OpenDialog>()
  const close = () => setDialog(undefined)
  const { verified, completed, rule } = deadline
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <header className="grid gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm text-muted-foreground"><bdi dir="ltr">{deadline.id}</bdi></p>
            <h1 className="text-2xl font-semibold text-balance">{format.text(deadline.title)}</h1>
          </div>
          <div className="flex flex-wrap gap-2">
            {deadline.can_reassign && (
              <Button variant="outline" onClick={() => setDialog('reassign')}><UserRoundPenIcon />{t('reassign.action')}</Button>
            )}
            {deadline.can_change && (
              <>
                <Button variant="outline" onClick={() => setDialog('dates')}><CalendarCogIcon />{t('change.action')}</Button>
                <Button onClick={() => setDialog('complete')}><CheckIcon />{t('complete.action')}</Button>
              </>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
          <UrgencyBadge deadline={deadline} />
          <VerificationBadge verification={deadline.verification} />
          {!completed && <span className="font-medium"><DaysText days={deadline.days_remaining} /></span>}
        </div>
      </header>

      {!verified && !completed && (
        <Notice
          tone="warning"
          title={t('warning.title')}
          action={deadline.can_verify && (
            <Button size="sm" variant="outline" onClick={() => setDialog('verify')}><BadgeCheckIcon />{t('warning.verify')}</Button>
          )}
        >
          <p>{t('warning.text')}</p>
        </Notice>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Widget title={t('page.details')}>
          <DetailsList
            items={[
              { label: t('list.due'), value: <DateText value={deadline.due_on} /> },
              { label: t('list.start'), value: <DateText value={deadline.start_on} /> },
              {
                label: t('list.trigger'),
                value: <>{format.text(deadline.trigger.name)} (<DateText value={deadline.trigger.date} />)</>,
                wide: true,
              },
              { label: t('list.case'), value: <><CaseLink row={deadline.case} /> <span className="font-normal text-muted-foreground">{format.text(deadline.case.court)}</span></> },
              { label: t('list.responsible'), value: format.text(deadline.responsible.name) },
              { label: t('list.matter'), value: <MatterLink matter={deadline.matter} />, wide: true },
              ...(verified
                ? [{
                    label: t('list.verification'),
                    value: t('verify.by', { name: format.text(verified.by.name), date: text.dateTime(verified.at) }),
                    wide: true,
                  }]
                : []),
            ]}
          />
        </Widget>
        <div className="grid gap-4">
          {completed && (
            <Widget title={t('page.completion')}>
              <DetailsList
                items={[
                  { label: t('page.completedOn'), value: <DateTimeText value={completed.at} /> },
                  { label: t('page.completedBy'), value: format.text(completed.by.name) },
                  ...(completed.note ? [{ label: t('page.note'), value: <bdi>{format.text(completed.note)}</bdi>, wide: true }] : []),
                  ...(completed.proof ? [{ label: t('page.proof'), value: <AttachedFileName file={completed.proof} />, wide: true }] : []),
                ]}
              />
            </Widget>
          )}
          <Widget title={t('list.rule')}>
            {rule ? (
              <>
                <div className="px-4 pb-3"><Notice tone="warning" title={t('demo')} /></div>
                <DetailsList
                  items={[
                    { label: t('rules.rule'), value: format.text(rule.title), wide: true },
                    { label: t('rules.days'), value: t('page.days', { count: rule.days }) },
                    { label: t('page.courtType'), value: format.text(rule.court_type) },
                    { label: t('page.reference'), value: format.text(rule.legal_reference), wide: true },
                  ]}
                />
              </>
            ) : <p className="px-4 pb-4 text-sm text-muted-foreground">{t('page.handEntered')}</p>}
          </Widget>
          <Widget title={t('page.history')}>
            <ol className="divide-y border-t">
              {deadline.history.map((event) => <HistoryRow key={event.id} event={event} />)}
            </ol>
          </Widget>
        </div>
      </div>

      <ConfirmDialog
        open={dialog === 'verify'}
        title={t('verify.title')}
        description={t('verify.description', { date: text.date(deadline.due_on) })}
        confirm={t('verify.confirm')}
        pending={verify.isPending}
        onCancel={close}
        onConfirm={() =>
          verify.mutate(undefined, {
            onSuccess: () => toast.success(t('verify.done')),
            onError: (error) => toast.error(errorMessage(error)),
            onSettled: close,
          })
        }
      />
      {dialog === 'dates' && <ChangeDatesDialog deadline={deadline} onClose={close} />}
      {dialog === 'reassign' && <ReassignDialog deadline={deadline} onClose={close} />}
      {dialog === 'complete' && <CompleteDialog deadline={deadline} onClose={close} />}
    </div>
  )
}

function HistoryRow({ event }: { event: DeadlineEvent }) {
  const { t } = useTranslation('deadlines')
  const format = useFormat()
  const text = useDateText()
  const range = (dates: { start_on: string; due_on: string }) =>
    `${t('change.from', { date: text.date(dates.start_on) })}${format.isRtl ? '، ' : ', '}${t('change.dueOn', { date: text.date(dates.due_on) })}`
  return (
    <li className="px-4 py-3 text-sm">
      <div className="flex flex-wrap justify-between gap-x-4">
        <p className="font-medium">
          {t(`event.${event.type}`)}
          {event.type === 'reassigned' && event.reason && ` ${format.text(event.reason)}`}
        </p>
        <DateTimeText value={event.at} className="text-muted-foreground" />
      </div>
      <p className="text-muted-foreground">{format.text(event.by.name)}</p>
      {event.dates && (
        <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3">
          <dt className="text-muted-foreground">{t('change.before')}</dt>
          <dd>{range(event.dates.from)}</dd>
          <dt className="text-muted-foreground">{t('change.after')}</dt>
          <dd>{range(event.dates.to)}</dd>
        </dl>
      )}
      {event.type !== 'reassigned' && event.reason && <p className="mt-1"><bdi>{format.text(event.reason)}</bdi></p>}
    </li>
  )
}
