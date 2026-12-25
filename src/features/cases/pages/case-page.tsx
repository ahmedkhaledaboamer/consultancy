import {
  ChevronDownIcon, FileCheckIcon, GavelIcon, PencilIcon, PlusIcon, StepForwardIcon, UserRoundPenIcon, UserRoundPlusIcon,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'
import { ActivityList } from '@/components/common/activity-list'
import { DateText } from '@/components/common/date-text'
import { DetailsList } from '@/components/common/details-list'
import { MatterLink } from '@/components/common/matter-link'
import { Notice } from '@/components/common/notice'
import { EmptyState, QueryView } from '@/components/common/states'
import { UrlTabs } from '@/components/common/url-tabs'
import { RowsSkeleton, Widget } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { AgreementList } from '@/features/advocates/components/agreement-list'
import { AdvocateName, LicenceBadge } from '@/features/advocates/components/badges'
import { useCan } from '@/features/auth/hooks'
import { DeadlineList } from '@/features/deadlines/components/deadline-list'
import { useDeadlineList } from '@/features/deadlines/hooks'
import { HearingList } from '@/features/hearings/components/hearing-list'
import { useHearingList } from '@/features/hearings/hooks'
import { ConfidentialBadge } from '@/features/matters/components/badges'
import { useDateText } from '@/lib/use-date-text'
import { useApiErrorMessage } from '@/lib/use-form-errors'
import { useFormat } from '@/lib/use-format'
import { AssignDialog } from '../components/assign-dialog'
import { CaseNumber, CaseStatusBadge } from '../components/badges'
import { DocumentsPanel } from '../components/documents-panel'
import { JudgmentDialog } from '../components/judgment-dialog'
import { JudgmentsTab } from '../components/judgments-tab'
import { LevelDialog } from '../components/level-dialog'
import { LevelTimeline } from '../components/level-timeline'
import { ClosingDialog, FilingDialog } from '../components/status-dialogs'
import { SuggestionsDialog } from '../components/suggestions-dialog'
import {
  useAddCaseDocument, useCase, useCaseActivity, useCaseAgreements, useCaseDocuments, useChangeCaseStatus,
} from '../hooks'
import type { CaseStatus, CourtCase, Judgment } from '../types'

export function CasePage() {
  const id = useParams().id!
  return (
    <QueryView page query={useCase(id)} skeleton={<RowsSkeleton />}>
      {(courtCase) => <CaseView key={courtCase.id} courtCase={courtCase} />}
    </QueryView>
  )
}

type OpenDialog = 'file' | 'close' | 'assign' | 'level' | 'judgment'

/** While a case has one of these statuses, the court can still hold hearings. */
const HEARD: CaseStatus[] = ['filed', 'ongoing', 'reserved']

function CaseView({ courtCase }: { courtCase: CourtCase }) {
  const { t } = useTranslation('cases')
  const [dialog, setDialog] = useState<OpenDialog>()
  const [reviewing, setReviewing] = useState<Judgment>()
  const close = () => setDialog(undefined)
  const recordJudgment = () => setDialog('judgment')
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <CaseHeader courtCase={courtCase} onOpen={setDialog} />
      <AdvocateNotice courtCase={courtCase} onAssign={() => setDialog('assign')} />
      <UrlTabs
        label={t('tabs.label')}
        tabs={[
          { key: 'overview', label: t('tabs.overview'), content: <Overview courtCase={courtCase} /> },
          { key: 'hearings', label: t('tabs.hearings'), content: <Hearings courtCase={courtCase} /> },
          {
            key: 'judgments',
            label: t('tabs.judgments'),
            content: <JudgmentsTab courtCase={courtCase} onRecord={recordJudgment} onReview={setReviewing} />,
          },
          { key: 'deadlines', label: t('tabs.deadlines'), content: <Deadlines courtCase={courtCase} /> },
          { key: 'documents', label: t('tabs.documents'), content: <Documents courtCase={courtCase} /> },
          { key: 'advocate', label: t('tabs.advocate'), content: <AdvocateTab courtCase={courtCase} onAssign={() => setDialog('assign')} /> },
          { key: 'activity', label: t('tabs.activity'), content: <Activity id={courtCase.id} /> },
        ]}
      />
      {dialog === 'file' && <FilingDialog courtCase={courtCase} onAssign={() => setDialog('assign')} onClose={close} />}
      {dialog === 'close' && <ClosingDialog courtCase={courtCase} onClose={close} />}
      {dialog === 'assign' && <AssignDialog courtCase={courtCase} onClose={close} />}
      {dialog === 'level' && <LevelDialog courtCase={courtCase} onClose={close} />}
      {dialog === 'judgment' && (
        <JudgmentDialog
          caseId={courtCase.id}
          onClose={close}
          onSaved={(judgment) => {
            toast.success(t('judgment.saved'))
            close()
            if (judgment.suggestions.length > 0) setReviewing(judgment)
          }}
        />
      )}
      {reviewing && <SuggestionsDialog judgment={reviewing} onClose={() => setReviewing(undefined)} />}
    </div>
  )
}

function CaseHeader({ courtCase, onOpen }: { courtCase: CourtCase; onOpen: (dialog: OpenDialog) => void }) {
  const { t } = useTranslation(['cases', 'common'])
  const format = useFormat()
  const errorMessage = useApiErrorMessage()
  const change = useChangeCaseStatus(courtCase.id)
  const { allowed_statuses: statuses } = courtCase

  const moveTo = (status: CaseStatus) => {
    if (status === 'filed') onOpen('file')
    else if (status === 'closed') onOpen('close')
    else {
      change.mutate({ status }, {
        onSuccess: () => toast.success(t('actions.changed', { status: t(`status.${status}`) })),
        onError: (error) => toast.error(errorMessage(error)),
      })
    }
  }

  return (
    <header className="grid gap-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground"><bdi dir="ltr">{courtCase.id}</bdi></p>
          <h1 className="text-2xl font-semibold text-balance">
            <CaseNumber value={courtCase.case_number} />
          </h1>
          <p className="mt-0.5"><MatterLink matter={courtCase.matter} /></p>
        </div>
        <div className="flex flex-wrap gap-2">
          {courtCase.can_edit && (
            <Button asChild variant="outline">
              <Link to={`/cases/${courtCase.id}/edit`}><PencilIcon />{t('common:actions.edit')}</Link>
            </Button>
          )}
          {statuses.length > 0 && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" disabled={change.isPending}>{t('actions.status')}<ChevronDownIcon /></Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuLabel>{t('actions.moveTo')}</DropdownMenuLabel>
                {statuses.map((status) => (
                  <DropdownMenuItem key={status} onSelect={() => moveTo(status)}>{t(`status.${status}`)}</DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {statuses.includes('filed') && (
            <Button onClick={() => onOpen('file')}><FileCheckIcon />{t('actions.file')}</Button>
          )}
          {courtCase.can_record_judgment && (
            <Button onClick={() => onOpen('judgment')}><GavelIcon />{t('actions.judgment')}</Button>
          )}
          {courtCase.next_levels.length > 0 && (
            <Button onClick={() => onOpen('level')}><StepForwardIcon className="rtl:-scale-x-100" />{t('actions.nextLevel')}</Button>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
        <span className="flex flex-wrap gap-1.5">
          <CaseStatusBadge status={courtCase.status} />
          {courtCase.confidential && <ConfidentialBadge />}
        </span>
        <span>{t(`level.${courtCase.level}`)} · {format.text(courtCase.court.name)}</span>
        <span>
          <span className="text-muted-foreground">{t('list.client')}: </span>
          <Link to={`/clients/${courtCase.client.id}`} className="font-medium underline-offset-4 hover:underline">
            {format.text(courtCase.client.name)}
          </Link>
        </span>
      </div>
    </header>
  )
}

/** Court work needs a licensed advocate, so a problem with that comes before everything else on the page. */
function AdvocateNotice({ courtCase, onAssign }: { courtCase: CourtCase; onAssign: () => void }) {
  const { t } = useTranslation('cases')
  const format = useFormat()
  const text = useDateText()
  const { advocate } = courtCase
  if (courtCase.status === 'closed') return null
  const action = courtCase.can_change_advocate && (
    <Button size="sm" variant="outline" onClick={onAssign}>{t(advocate ? 'actions.replace' : 'actions.assign')}</Button>
  )
  if (!advocate) {
    return <Notice tone="warning" title={t('licence.missingTitle')} action={action}><p>{t('licence.missing')}</p></Notice>
  }
  if (advocate.licence.state === 'valid') return null
  const { state, expires_on } = advocate.licence
  return (
    <Notice tone={state === 'expired' ? 'danger' : 'warning'} title={t(`licence.${state}Title`)} action={action}>
      <p>{t(`licence.${state}`, { name: format.text(advocate.name), date: text.date(expires_on) })}</p>
    </Notice>
  )
}

function Overview({ courtCase }: { courtCase: CourtCase }) {
  const { t } = useTranslation('cases')
  const format = useFormat()
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Widget title={t('overview.timeline')} description={t('overview.timelineHint')} className="lg:col-span-2">
        <LevelTimeline levels={courtCase.levels} />
      </Widget>
      <Widget title={t('overview.details')}>
        <DetailsList
          items={[
            { label: t('overview.number'), value: <CaseNumber value={courtCase.case_number} /> },
            { label: t('overview.type'), value: format.text(courtCase.type.name) },
            { label: t('list.court'), value: format.text(courtCase.court.name) },
            { label: t('overview.circuit'), value: courtCase.circuit && format.text(courtCase.circuit.name) },
            { label: t('overview.filedOn'), value: courtCase.filed_on && <DateText value={courtCase.filed_on} /> },
            { label: t('overview.claim'), value: courtCase.claim_amount && format.money(courtCase.claim_amount), ltr: true },
          ]}
        />
      </Widget>
      <Widget title={t('overview.parties')}>
        <DetailsList
          items={[
            { label: t('list.client'), value: format.text(courtCase.client.name) },
            { label: t('overview.clientRole'), value: t(`role.${courtCase.client_role}`) },
            { label: t('overview.opponents'), value: courtCase.opponents.map((o) => format.text(o.name)).join(format.isRtl ? '، ' : ', ') },
            { label: t('overview.counsel'), value: courtCase.opposing_counsel && <bdi>{courtCase.opposing_counsel}</bdi> },
            { label: t('list.consultant'), value: format.text(courtCase.consultant.name) },
            { label: t('list.advocate'), value: courtCase.advocate ? <AdvocateName advocate={courtCase.advocate} link /> : t('list.noAdvocate') },
          ]}
        />
      </Widget>
    </div>
  )
}

function Hearings({ courtCase }: { courtCase: CourtCase }) {
  const { t } = useTranslation('hearings')
  return (
    <Widget
      title={t('title')}
      description={t('description')}
      action={courtCase.can_edit && HEARD.includes(courtCase.status) && (
        <Button asChild variant="outline">
          <Link to={`/hearings/new?case=${courtCase.id}`}><PlusIcon />{t('new')}</Link>
        </Button>
      )}
    >
      <QueryView
        query={useHearingList({ case: courtCase.id })}
        skeleton={<RowsSkeleton />}
        isEmpty={(rows) => rows.length === 0}
        empty={<EmptyState title={t('list.empty')} />}
      >
        {(rows) => <HearingList hearings={rows.toReversed()} />}
      </QueryView>
    </Widget>
  )
}

function Deadlines({ courtCase }: { courtCase: CourtCase }) {
  const { t } = useTranslation('deadlines')
  const can = useCan()
  return (
    <Widget
      title={t('title')}
      description={t('description')}
      action={courtCase.can_edit && can('deadlines.manage') && (
        <Button asChild variant="outline">
          <Link to={`/deadlines/new?case=${courtCase.id}`}><PlusIcon />{t('new')}</Link>
        </Button>
      )}
    >
      <QueryView
        query={useDeadlineList({ case: courtCase.id, per_page: 100 })}
        skeleton={<RowsSkeleton />}
        isEmpty={(result) => result.data.length === 0}
        empty={<EmptyState title={t('list.empty')} />}
      >
        {(result) => <DeadlineList deadlines={result.data} />}
      </QueryView>
    </Widget>
  )
}

function Documents({ courtCase }: { courtCase: CourtCase }) {
  const add = useAddCaseDocument(courtCase.id)
  return <DocumentsPanel query={useCaseDocuments(courtCase.id)} onAdd={courtCase.can_edit ? add.mutateAsync : undefined} />
}

function AdvocateTab({ courtCase, onAssign }: { courtCase: CourtCase; onAssign: () => void }) {
  const { t } = useTranslation(['cases', 'advocates'])
  const format = useFormat()
  const { advocate } = courtCase
  return (
    <div className="grid gap-4">
      <Widget
        title={t('list.advocate')}
        action={courtCase.can_change_advocate && (
          <Button variant="outline" onClick={onAssign}>
            {advocate ? <UserRoundPenIcon /> : <UserRoundPlusIcon />}
            {t(advocate ? 'actions.replace' : 'actions.assign')}
          </Button>
        )}
      >
        {advocate ? (
          <DetailsList
            items={[
              {
                label: t('advocates:list.advocate'),
                value: <Link to={`/advocates/${advocate.id}`} className="text-primary underline-offset-4 hover:underline">{format.text(advocate.name)}</Link>,
              },
              { label: t('advocates:list.firm'), value: format.text(advocate.firm) },
              { label: t('advocates:list.licence'), value: <LicenceBadge licence={advocate.licence} /> },
              { label: t('advocates:fields.expires'), value: <DateText value={advocate.licence.expires_on} /> },
            ]}
          />
        ) : <EmptyState title={t('licence.missingTitle')} />}
      </Widget>
      <Widget title={t('advocates:agreement.title')} description={t('advocates:fees.vatNote')}>
        <QueryView
          query={useCaseAgreements(courtCase.id)}
          skeleton={<RowsSkeleton />}
          isEmpty={(rows) => rows.length === 0}
          empty={<EmptyState title={t('advocates:agreement.empty')} />}
        >
          {(rows) => <AgreementList agreements={rows} terms fees />}
        </QueryView>
      </Widget>
    </div>
  )
}

const Activity = ({ id }: { id: string }) => <ActivityList query={useCaseActivity(id)} />
