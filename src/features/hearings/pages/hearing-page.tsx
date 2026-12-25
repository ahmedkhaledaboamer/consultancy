import { ArrowRightIcon, CheckIcon, CircleCheckIcon, CircleDashedIcon, ClipboardCheckIcon, ListPlusIcon, PencilIcon, VideoIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'
import { DateText, DateTimeText, TimeRange } from '@/components/common/date-text'
import { DetailsList } from '@/components/common/details-list'
import { MatterLink } from '@/components/common/matter-link'
import { Notice } from '@/components/common/notice'
import { QueryView } from '@/components/common/states'
import { StatusBadge } from '@/components/common/status-badge'
import { RowsSkeleton, Widget } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { AdvocateName } from '@/features/advocates/components/badges'
import { useCan } from '@/features/auth/hooks'
import { CaseLink } from '@/features/cases/components/badges'
import { useDateText } from '@/lib/use-date-text'
import { useApiErrorMessage } from '@/lib/use-form-errors'
import { useFormat } from '@/lib/use-format'
import { OutcomeDialog } from '../components/outcome-dialog'
import { HearingStateBadge } from '../components/state-badge'
import { useCreateTask, useHearing } from '../hooks'
import type { Hearing, HearingLink } from '../types'

export function HearingPage() {
  const id = useParams().id!
  return (
    <QueryView page query={useHearing(id)} skeleton={<RowsSkeleton />}>
      {(hearing) => <HearingView key={hearing.id} hearing={hearing} />}
    </QueryView>
  )
}

function HearingView({ hearing }: { hearing: Hearing }) {
  const { t } = useTranslation(['hearings', 'cases', 'common'])
  const format = useFormat()
  const text = useDateText()
  const [recording, setRecording] = useState(false)
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground"><bdi dir="ltr">{hearing.id}</bdi></p>
          <h1 className="text-2xl font-semibold text-balance">{format.text(hearing.type.name)}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2">
            <span className="font-medium">
              {text.weekday(hearing.starts_at)} <DateText value={hearing.starts_at} /> <TimeRange start={hearing.starts_at} end={hearing.ends_at} />
            </span>
            <HearingStateBadge state={hearing.state} />
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {hearing.can_edit && (
            <Button asChild variant="outline">
              <Link to={`/hearings/${hearing.id}/edit`}><PencilIcon />{t('common:actions.edit')}</Link>
            </Button>
          )}
          {hearing.can_record_outcome && (
            <Button onClick={() => setRecording(true)}><ClipboardCheckIcon />{t('outcome.record')}</Button>
          )}
        </div>
      </header>

      {hearing.advocate?.licence.state === 'expired' && (
        <Notice tone="danger" title={t('cases:licence.expiredTitle')}>
          <p>{t('cases:licence.expired', { name: format.text(hearing.advocate.name), date: text.date(hearing.advocate.licence.expires_on) })}</p>
        </Notice>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="grid gap-4">
          <Widget title={t('page.details')}>
            <DetailsList
              items={[
                { label: t('fields.case'), value: <CaseLink row={hearing.case} /> },
                { label: t('fields.level'), value: t(`cases:level.${hearing.level}`) },
                { label: t('fields.matter'), value: <MatterLink matter={hearing.matter} />, wide: true },
                { label: t('fields.client'), value: format.text(hearing.client) },
                { label: t('fields.court'), value: format.text(hearing.court.name) },
                { label: t('fields.room'), value: hearing.room && <bdi>{hearing.room}</bdi> },
                {
                  label: t('fields.video'),
                  value: hearing.video_link && (
                    <a href={hearing.video_link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-primary underline underline-offset-4">
                      <VideoIcon aria-hidden className="size-4" />
                      {t('fields.joinVideo')}
                    </a>
                  ),
                },
                { label: t('fields.advocate'), value: hearing.advocate && <AdvocateName advocate={hearing.advocate} link /> },
                { label: t('fields.consultant'), value: format.text(hearing.consultant.name) },
                { label: t('fields.attendees'), value: hearing.attendees.map((p) => format.text(p.name)).join(format.isRtl ? '، ' : ', '), wide: true },
              ]}
            />
          </Widget>
          {(hearing.previous || hearing.next) && (
            <Widget title={t('chain.title')}>
              <ul className="grid gap-2 px-4 pb-4 text-sm">
                {hearing.previous && <ChainRow label={t('chain.previous')} link={hearing.previous} />}
                {hearing.next && <ChainRow label={t('chain.next')} link={hearing.next} />}
              </ul>
            </Widget>
          )}
        </div>
        <div className="grid gap-4">
          <OutcomeWidget hearing={hearing} />
          <Widget title={t('page.preparation')}>
            <div className="grid gap-3 px-4 pb-4 text-sm">
              <div>
                <h3 className="text-muted-foreground">{t('fields.notes')}</h3>
                <p className="mt-0.5 whitespace-pre-line"><bdi>{format.text(hearing.notes) || t('page.noNotes')}</bdi></p>
              </div>
              {hearing.required_documents.length > 0 && (
                <div>
                  <h3 className="text-muted-foreground">{t('fields.documents')}</h3>
                  <ul className="mt-1 grid gap-1.5">
                    {hearing.required_documents.map((document) => (
                      <li key={document.name} className="flex items-center justify-between gap-3">
                        <bdi>{document.name}</bdi>
                        <StatusBadge tone={document.ready ? 'success' : 'warning'} icon={document.ready ? CircleCheckIcon : CircleDashedIcon}>
                          {t(document.ready ? 'fields.ready' : 'fields.notReady')}
                        </StatusBadge>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </Widget>
        </div>
      </div>
      {recording && <OutcomeDialog hearing={hearing} onClose={() => setRecording(false)} />}
    </div>
  )
}

function ChainRow({ label, link }: { label: string; link: HearingLink }) {
  return (
    <li className="flex flex-wrap items-center gap-2">
      <ArrowRightIcon aria-hidden className="size-4 text-muted-foreground rtl:-scale-x-100" />
      <span>
        {label}{' '}
        <Link to={`/hearings/${link.id}`} className="text-primary underline underline-offset-4"><DateTimeText value={link.starts_at} /></Link>
      </span>
      <HearingStateBadge state={link.state} />
    </li>
  )
}

function OutcomeWidget({ hearing }: { hearing: Hearing }) {
  const { t } = useTranslation('hearings')
  const format = useFormat()
  const can = useCan()
  const { outcome } = hearing
  if (!outcome) {
    return (
      <Widget title={t('outcome.title')}>
        <p className="px-4 pb-4 text-sm text-muted-foreground">
          {t(hearing.state === 'needs_update' ? 'needs.description' : 'outcome.pending')}
        </p>
      </Widget>
    )
  }
  return (
    <Widget title={t('outcome.title')}>
      <DetailsList
        items={[
          { label: t('outcome.result'), value: t(`result.${outcome.result}`), wide: true },
          { label: t('outcome.decision'), value: <bdi>{format.text(outcome.decision)}</bdi>, wide: true },
        ]}
      />
      {outcome.result === 'judgment' && hearing.case_status !== 'judged' && hearing.case_status !== 'closed' && can('cases.manage') && (
        <div className="px-4 pb-4">
          <Notice
            tone="info"
            title={t('outcome.judgmentNext')}
            action={<Button asChild size="sm" variant="outline"><Link to={`/cases/${hearing.case.id}?tab=judgments`}>{t('outcome.recordJudgment')}</Link></Button>}
          />
        </div>
      )}
      <h3 className="border-t px-4 pt-3 text-sm font-medium">{t('outcome.actions')}</h3>
      {hearing.actions.length === 0
        ? <p className="px-4 pt-1 pb-4 text-sm text-muted-foreground">{t('task.noActions')}</p>
        : <Actions hearing={hearing} />}
      <p className="border-t px-4 py-3 text-sm text-muted-foreground">
        {t('outcome.recordedBy', { name: format.text(outcome.recorded_by.name) })} · <DateTimeText value={outcome.recorded_at} />
      </p>
    </Widget>
  )
}

function Actions({ hearing }: { hearing: Hearing }) {
  const { t } = useTranslation('hearings')
  const format = useFormat()
  const can = useCan()
  const errorMessage = useApiErrorMessage()
  const create = useCreateTask(hearing.id)
  return (
    <ul className="divide-y">
      {hearing.actions.map((action) => {
        const shown = action.task?.details ?? action
        return (
          <li key={action.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-4 py-3 text-sm">
            <div className="min-w-0">
              <p className="font-medium"><bdi>{format.text(shown.title)}</bdi></p>
              <p className="text-muted-foreground">
                {format.text(shown.assignee.name)} · {t('outcome.dueOn')}: {shown.due_on ? <DateText value={shown.due_on} /> : '—'}
              </p>
            </div>
            {action.task ? (
              <span className="flex flex-wrap items-center gap-2">
                <StatusBadge tone="success" icon={CheckIcon}>{t('task.created')}</StatusBadge>
                {action.task.details && (
                  <Button asChild variant="outline" size="sm">
                    <Link to={`/tasks/${action.task.id}`} aria-label={t('task.openLabel', { title: format.text(shown.title) })}>{t('task.open')}</Link>
                  </Button>
                )}
              </span>
            ) : can('cases.manage') && (
              <Button
                variant="outline"
                size="sm"
                disabled={create.isPending}
                aria-label={t('task.label', { title: format.text(action.title) })}
                onClick={() =>
                  create.mutate(action.id, {
                    onSuccess: () => toast.success(t('task.created')),
                    onError: (error) => toast.error(errorMessage(error)),
                  })
                }
              >
                <ListPlusIcon />
                {t('task.create')}
              </Button>
            )}
          </li>
        )
      })}
    </ul>
  )
}
