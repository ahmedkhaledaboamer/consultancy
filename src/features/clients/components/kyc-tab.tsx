import { zodResolver } from '@hookform/resolvers/zod'
import { CircleAlertIcon, CircleCheckIcon, TriangleAlertIcon } from 'lucide-react'
import { useState } from 'react'
import { FormProvider, useForm, useWatch, type Resolver } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { DetailsList } from '@/components/common/details-list'
import { CheckboxField, SelectField, TextField } from '@/components/common/fields'
import { ReasonDialog } from '@/components/common/reason-dialog'
import { Spinner } from '@/components/common/spinner'
import { StatusBadge } from '@/components/common/status-badge'
import { useUnsavedChanges } from '@/components/common/use-unsaved-changes'
import { Widget } from '@/components/common/widget'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { useCan } from '@/features/auth/hooks'
import { applyServerErrors } from '@/lib/form-errors'
import { useApiErrorMessage } from '@/lib/use-form-errors'
import { useFormat } from '@/lib/use-format'
import { useDecideKyc, useSaveKyc } from '../hooks'
import { RISK_LEVELS, SCREENING_STATUSES, type Client, type Kyc, type KycInput, type RiskLevel } from '../types'
import { KycBadge, RiskBadge } from './badges'
import { DocumentBadge } from './document-badge'

export function KycTab({ client }: { client: Client }) {
  const { t } = useTranslation('clients')
  const canManage = useCan()('clients.manage')
  const flagged = client.kyc.documents.filter((d) => d.state === 'expiring' || d.state === 'expired')
  return (
    <div className="grid gap-4">
      {flagged.length > 0 && (
        <div role="note" className="flex gap-2.5 rounded-lg border border-warning/40 bg-warning-soft p-3 text-sm text-warning">
          <TriangleAlertIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
          <div>
            <p className="font-medium">{t('kyc.expiryWarning')}</p>
            <ul>
              {flagged.map((document) => (
                <li key={document.key}>
                  {t(`documents.${document.key}`)}
                  {': '}
                  {document.state === 'expired'
                    ? t('documents.state.expired')
                    : t('documents.expiresIn', { count: document.days_remaining ?? 0 })}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
        {canManage && client.status === 'active' ? <KycForm client={client} /> : <KycReadOnly kyc={client.kyc} />}
        <DecisionPanel client={client} />
      </div>
    </div>
  )
}

function KycReadOnly({ kyc }: { kyc: Kyc }) {
  const { t } = useTranslation('clients')
  const format = useFormat()
  return (
    <div className="grid gap-4">
      <Widget title={t('kyc.assessment')}>
        <DetailsList
          items={[
            { label: t('list.risk'), value: <RiskBadge risk={kyc.risk} /> },
            { label: t('kyc.pep'), value: t(kyc.pep ? 'kyc.yes' : 'kyc.no') },
            { label: t('kyc.screening'), value: t(`screening.${kyc.screening}`) },
            { label: t('kyc.screenedOn'), value: kyc.screened_on && format.date(kyc.screened_on) },
          ]}
        />
      </Widget>
      <Widget title={t('kyc.checklist')}>
        <DocumentRows kyc={kyc} />
      </Widget>
    </div>
  )
}

export function DocumentRows({ kyc, receivedOnly = false }: { kyc: Kyc; receivedOnly?: boolean }) {
  const { t } = useTranslation('clients')
  const format = useFormat()
  return (
    <ul className="divide-y border-t">
      {kyc.documents
        .filter((document) => !receivedOnly || document.received_on)
        .map((document) => (
          <li key={document.key} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 text-sm">
            <div>
              <p className="font-medium">{t(`documents.${document.key}`)}</p>
              <p className="text-muted-foreground">
                {document.received_on
                  ? t('documents.receivedOn', { date: format.date(document.received_on) })
                  : t(document.required ? 'documents.required' : 'documents.ifAvailable')}
                {document.received_on && document.expires_on && ` · ${t('documents.expiresOn', { date: format.date(document.expires_on) })}`}
              </p>
            </div>
            <DocumentBadge document={document} />
          </li>
        ))}
    </ul>
  )
}

const kycSchema = z.object({
  risk: z.enum(['', ...RISK_LEVELS]),
  pep: z.boolean(),
  screening: z.enum(SCREENING_STATUSES),
  documents: z.array(z.object({ key: z.string(), received: z.boolean(), expires_on: z.string() })),
})
type KycFormValues = z.infer<typeof kycSchema>

const kycDefaults = (kyc: Kyc): KycFormValues => ({
  risk: kyc.risk ?? '',
  pep: kyc.pep,
  screening: kyc.screening,
  documents: kyc.documents.map((d) => ({ key: d.key, received: d.received_on !== null, expires_on: d.expires_on ?? '' })),
})

function KycForm({ client }: { client: Client }) {
  const { t } = useTranslation(['clients', 'common'])
  const format = useFormat()
  const errorMessage = useApiErrorMessage()
  const save = useSaveKyc(client.id)
  const [error, setError] = useState<string>()
  const form = useForm<KycFormValues>({
    resolver: zodResolver(kycSchema) as Resolver<KycFormValues>,
    defaultValues: kycDefaults(client.kyc),
  })
  const received = useWatch({ control: form.control, name: 'documents' })
  const { prompt } = useUnsavedChanges(form.formState.isDirty)

  const submit = form.handleSubmit(async (values) => {
    setError(undefined)
    try {
      const input: KycInput = {
        ...values,
        risk: (values.risk || null) as RiskLevel | null,
        documents: client.kyc.documents.map(({ key }, index) => ({
          key,
          received: values.documents[index]!.received,
          expires_on: values.documents[index]!.expires_on || null,
        })),
      }
      const saved = await save.mutateAsync(input)
      form.reset(kycDefaults(saved.kyc))
      toast.success(t('kyc.saved'))
      if (client.kyc_status === 'approved' && saved.kyc_status === 'pending') toast.warning(t('form.kycReset'))
    } catch (failure) {
      if (!applyServerErrors(form, failure)) setError(errorMessage(failure))
    }
  })

  return (
    <FormProvider {...form}>
      <form noValidate className="grid gap-4" onSubmit={(event) => void submit(event)}>
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <Widget title={t('kyc.assessment')}>
          <div className="grid gap-4 px-4 pb-4 sm:grid-cols-2">
            <SelectField
              name="risk"
              label={t('list.risk')}
              options={RISK_LEVELS.map((value) => ({ value, label: t(`riskFull.${value}`) }))}
            />
            <SelectField
              name="screening"
              label={t('kyc.screening')}
              hint={client.kyc.screened_on ? t('kyc.screenedOnDate', { date: format.date(client.kyc.screened_on) }) : undefined}
              options={SCREENING_STATUSES.map((value) => ({ value, label: t(`screening.${value}`) }))}
            />
            <div className="sm:col-span-2">
              <CheckboxField name="pep" label={t('kyc.pep')} hint={t('kyc.pepHint')} />
            </div>
          </div>
        </Widget>
        <Widget title={t('kyc.checklist')} description={t('kyc.checklistHint')}>
          <ul className="divide-y border-t">
            {client.kyc.documents.map((document, index) => (
              <li key={document.key} className="grid items-center gap-x-4 gap-y-2 px-4 py-3 sm:grid-cols-[1fr_auto_11rem]">
                <CheckboxField
                  name={`documents.${index}.received`}
                  label={t(`documents.${document.key}`)}
                  hint={document.received_on
                    ? t('documents.receivedOn', { date: format.date(document.received_on) })
                    : t(document.required ? 'documents.required' : 'documents.ifAvailable')}
                />
                <div><DocumentBadge document={document} /></div>
                {document.expiry_from_client ? (
                  <p className="text-sm text-muted-foreground">
                    {document.expires_on && t('documents.expiresOn', { date: format.date(document.expires_on) })}
                  </p>
                ) : received[index]?.received ? (
                  <TextField name={`documents.${index}.expires_on`} label={t('documents.expiry')} type="date" script="code" optional />
                ) : <span />}
              </li>
            ))}
          </ul>
        </Widget>
        <div className="flex justify-end">
          <Button type="submit" disabled={!form.formState.isDirty || form.formState.isSubmitting}>
            {form.formState.isSubmitting && <Spinner />}
            {t('kyc.save')}
          </Button>
        </div>
      </form>
      {prompt}
    </FormProvider>
  )
}

function DecisionPanel({ client }: { client: Client }) {
  const { t } = useTranslation('clients')
  const format = useFormat()
  const can = useCan()
  const decide = useDecideKyc(client.id)
  const [deciding, setDeciding] = useState<'approved' | 'rejected'>()
  const { kyc } = client
  const ready = kyc.approval_blockers.length === 0
  const canDecide = can('kyc.approve') && client.status === 'active'
  return (
    <Widget title={t('kyc.decision')} action={<KycBadge status={kyc.status} />}>
      <div className="grid gap-3 px-4 pb-4 text-sm">
        {ready ? (
          <p className="flex items-start gap-2">
            <CircleCheckIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
            {t('kyc.ready')}
          </p>
        ) : (
          <div>
            <p className="font-medium">{t('kyc.blockers')}</p>
            <ul className="mt-1.5 grid gap-1">
              {kyc.approval_blockers.map((blocker) => (
                <li key={blocker.en} className="flex items-start gap-2">
                  <CircleAlertIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
                  {format.text(blocker)}
                </li>
              ))}
            </ul>
          </div>
        )}
        {canDecide ? (
          <div className="flex flex-wrap gap-2">
            {kyc.status !== 'approved' && (
              <Button disabled={!ready} onClick={() => setDeciding('approved')}>{t('kyc.approve')}</Button>
            )}
            <Button variant="destructive" onClick={() => setDeciding('rejected')}>{t('kyc.reject')}</Button>
          </div>
        ) : (
          <p className="text-muted-foreground">{t(client.status === 'active' ? 'kyc.partnerDecides' : 'kyc.archived')}</p>
        )}
      </div>
      <h3 className="border-t px-4 pt-3 pb-2 text-sm font-medium">{t('kyc.history')}</h3>
      {kyc.decisions.length === 0 ? (
        <p className="px-4 pb-4 text-sm text-muted-foreground">{t('kyc.noHistory')}</p>
      ) : (
        <ol className="divide-y border-t text-sm">
          {kyc.decisions.map((entry) => (
            <li key={entry.id} className="grid gap-1 px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <StatusBadge tone={entry.decision === 'approved' ? 'success' : 'danger'}>{t(`kycStatus.${entry.decision}`)}</StatusBadge>
                <time dateTime={entry.created_at} className="text-muted-foreground">{format.dateTimeFull(entry.created_at)}</time>
              </div>
              <p><bdi>{format.text(entry.reason)}</bdi></p>
              <p className="text-muted-foreground">{format.text(entry.by.name)}</p>
            </li>
          ))}
        </ol>
      )}
      {deciding && (
        <ReasonDialog
          title={t(deciding === 'approved' ? 'kyc.approveTitle' : 'kyc.rejectTitle')}
          description={t(deciding === 'approved' ? 'kyc.approveDescription' : 'kyc.rejectDescription')}
          submit={t(deciding === 'approved' ? 'kyc.approve' : 'kyc.reject')}
          destructive={deciding === 'rejected'}
          onClose={() => setDeciding(undefined)}
          onSubmit={async (reason) => {
            await decide.mutateAsync({ decision: deciding, reason })
            toast.success(t(deciding === 'approved' ? 'kyc.approvedToast' : 'kyc.rejectedToast'))
          }}
        />
      )}
    </Widget>
  )
}
