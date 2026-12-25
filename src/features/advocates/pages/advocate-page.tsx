import { PencilIcon, PlusIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { DateText } from '@/components/common/date-text'
import { DetailsList } from '@/components/common/details-list'
import { Notice } from '@/components/common/notice'
import { EmptyState, QueryView } from '@/components/common/states'
import { UrlTabs, type TabItem } from '@/components/common/url-tabs'
import { RowsSkeleton, Widget } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { useCan } from '@/features/auth/hooks'
import { CaseList } from '@/features/cases/components/case-list'
import { DocumentsPanel } from '@/features/cases/components/documents-panel'
import { useDateText } from '@/lib/use-date-text'
import { useDownload } from '@/lib/use-download'
import { useFormat } from '@/lib/use-format'
import { advocatesApi } from '../api'
import { AgreementDialog } from '../components/agreement-dialog'
import { AgreementList, FeeFigures } from '../components/agreement-list'
import { LicenceBadge } from '../components/badges'
import { useAddAdvocateDocument, useAdvocate, useAdvocateCases, useAdvocateDocuments, useAgreements } from '../hooks'
import type { Advocate, FeeTotals, Licence } from '../types'

export function AdvocatePage() {
  const id = useParams().id!
  return (
    <QueryView page query={useAdvocate(id)} skeleton={<RowsSkeleton />}>
      {(advocate) => <Profile key={advocate.id} advocate={advocate} />}
    </QueryView>
  )
}

function Profile({ advocate }: { advocate: Advocate }) {
  const { t } = useTranslation(['advocates', 'common'])
  const format = useFormat()
  const can = useCan()
  const { id, licence, profile, fees } = advocate
  // The API leaves out the profile for roles that only pay fees.
  const tabs: TabItem[] = [
    ...(profile && licence
      ? [
          { key: 'details', label: t('tabs.details'), content: <Details advocate={advocate} profile={profile} licence={licence} /> },
          { key: 'cases', label: t('tabs.cases'), content: <AssignedCases id={id} /> },
          { key: 'agreements', label: t('tabs.agreements'), content: <Agreements id={id} /> },
        ]
      : []),
    ...(fees ? [{ key: 'fees', label: t('tabs.fees'), content: <Fees id={id} totals={fees} terms={!profile} /> }] : []),
    ...(profile ? [{ key: 'documents', label: t('tabs.documents'), content: <Documents id={id} /> }] : []),
  ]
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground"><bdi dir="ltr">{id}</bdi></p>
          <h1 className="text-2xl font-semibold text-balance">{format.text(advocate.name)}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-muted-foreground">
            {format.text(advocate.firm)}
            {licence && <LicenceBadge licence={licence} full />}
          </p>
        </div>
        {can('advocates.manage') && (
          <Button asChild variant="outline">
            <Link to={`/advocates/${id}/edit`}>
              <PencilIcon />
              {t('common:actions.edit')}
            </Link>
          </Button>
        )}
      </header>
      {licence && <LicenceNotice licence={licence} />}
      <UrlTabs label={t('tabs.label')} tabs={tabs} />
    </div>
  )
}

function LicenceNotice({ licence }: { licence: Licence }) {
  const { t } = useTranslation('advocates')
  const date = useDateText().date(licence.expires_on)
  if (licence.state === 'valid') return null
  return licence.state === 'expired' ? (
    <Notice tone="danger" title={t('warning.expiredTitle')}><p>{t('warning.expired', { date })}</p></Notice>
  ) : (
    <Notice tone="warning" title={t('warning.expiringTitle', { count: licence.days_remaining })}>
      <p>{t('warning.expiring', { date })}</p>
    </Notice>
  )
}

function Details({ advocate, profile, licence }: { advocate: Advocate; profile: NonNullable<Advocate['profile']>; licence: Licence }) {
  const { t } = useTranslation('advocates')
  const format = useFormat()
  const comma = format.isRtl ? '، ' : ', '
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Widget title={t('form.identity')}>
        <DetailsList
          items={[
            { label: t('fields.name_en'), value: advocate.name.en, ltr: true },
            { label: t('fields.name_ar'), value: <bdi lang="ar" dir="rtl">{advocate.name.ar}</bdi> },
            { label: t('fields.firm_en'), value: advocate.firm.en, ltr: true },
            { label: t('fields.firm_ar'), value: <bdi lang="ar" dir="rtl">{advocate.firm.ar}</bdi> },
          ]}
        />
      </Widget>
      <Widget title={t('form.licence')}>
        <DetailsList
          items={[
            { label: t('fields.number'), value: profile.licence_number, ltr: true },
            { label: t('fields.authority'), value: format.text(profile.authority.name) },
            { label: t('fields.expires'), value: <DateText value={licence.expires_on} /> },
          ]}
        />
      </Widget>
      <Widget title={t('form.practice')}>
        <DetailsList
          items={[
            { label: t('fields.courts'), value: advocate.courts?.map((court) => format.text(court)).join(comma), wide: true },
            { label: t('fields.languages'), value: profile.languages.map((value) => t(`language.${value}`)).join(comma), wide: true },
          ]}
        />
      </Widget>
      <Widget title={t('form.contact')}>
        <DetailsList
          items={[
            { label: t('fields.phone'), value: <a href={`tel:${profile.phone.replaceAll(' ', '')}`} className="underline underline-offset-4">{profile.phone}</a>, ltr: true },
            { label: t('fields.email'), value: <a href={`mailto:${profile.email}`} className="underline underline-offset-4">{profile.email}</a>, ltr: true },
            { label: t('fields.address'), value: format.text(profile.address), wide: true },
          ]}
        />
      </Widget>
    </div>
  )
}

function AssignedCases({ id }: { id: string }) {
  const { t } = useTranslation('advocates')
  return (
    <Widget title={t('tabs.cases')}>
      <QueryView
        query={useAdvocateCases(id)}
        skeleton={<RowsSkeleton />}
        isEmpty={(rows) => rows.length === 0}
        empty={<EmptyState title={t('cases.empty')} />}
      >
        {(rows) => <CaseList cases={rows} />}
      </QueryView>
    </Widget>
  )
}

function Agreements({ id }: { id: string }) {
  const { t } = useTranslation('advocates')
  const can = useCan()
  const cases = useAdvocateCases(id)
  const [adding, setAdding] = useState(false)
  return (
    <Widget
      title={t('agreement.title')}
      action={can('advocates.manage') && (
        <Button variant="outline" disabled={!cases.data} onClick={() => setAdding(true)}>
          <PlusIcon />
          {t('agreement.add')}
        </Button>
      )}
    >
      <QueryView
        query={useAgreements(id)}
        skeleton={<RowsSkeleton />}
        isEmpty={(rows) => rows.length === 0}
        empty={<EmptyState title={t('agreement.empty')} />}
      >
        {(rows) => <AgreementList agreements={rows} terms />}
      </QueryView>
      {adding && cases.data && <AgreementDialog advocateId={id} cases={cases.data} onClose={() => setAdding(false)} />}
    </Widget>
  )
}

/** Without the agreements tab, the terms appear next to the payments. */
function Fees({ id, totals, terms }: { id: string; totals: FeeTotals; terms: boolean }) {
  const { t } = useTranslation('advocates')
  return (
    <div className="grid gap-4">
      <Widget title={t('fees.totals')} description={t('fees.vatNote')}>
        <FeeFigures totals={totals} />
      </Widget>
      <Widget title={t('fees.title')}>
        <QueryView
          query={useAgreements(id)}
          skeleton={<RowsSkeleton />}
          isEmpty={(rows) => rows.length === 0}
          empty={<EmptyState title={t('agreement.empty')} />}
        >
          {(rows) => <AgreementList agreements={rows} terms={terms} fees />}
        </QueryView>
      </Widget>
    </div>
  )
}

function Documents({ id }: { id: string }) {
  const { t } = useTranslation('advocates')
  const can = useCan()
  const add = useAddAdvocateDocument(id)
  const { download } = useDownload()
  return (
    <DocumentsPanel
      query={useAdvocateDocuments(id)}
      description={t('documents.description')}
      onAdd={can('advocates.manage') ? add.mutateAsync : undefined}
      onDownload={(file) => download(advocatesApi.documentFile(id, file.id), file.name)}
    />
  )
}
