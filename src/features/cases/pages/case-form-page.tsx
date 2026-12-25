import { zodResolver } from '@hookform/resolvers/zod'
import { FormProvider, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { CheckboxGroup } from '@/components/common/checkbox-group'
import { ChoiceField, FieldGroup, MoneyField, SelectField, TextField } from '@/components/common/fields'
import { FormPage } from '@/components/common/form-page'
import { PageHeader } from '@/components/common/page-header'
import { QueryView } from '@/components/common/states'
import { useUnsavedChanges } from '@/components/common/use-unsaved-changes'
import { RowsSkeleton } from '@/components/common/widget'
import { useAdvocateOptions } from '@/features/advocates/hooks'
import { useConsultants } from '@/features/clients/hooks'
import type { LocalizedText } from '@/lib/types'
import { useFieldChange } from '@/lib/use-field-change'
import { useFormat } from '@/lib/use-format'
import { useSubmit } from '@/lib/use-submit'
import { CourtFields } from '../components/court-fields'
import { useAdvocateChoices } from '../components/use-advocate-options'
import { useCase, useCaseMatters, useCourtOptions, useSaveCase } from '../hooks'
import { caseDefaults, caseSchema } from '../schemas'
import { CASE_LEVELS, CLIENT_ROLES, type CaseMatterOption, type CourtCase, type CourtOptions } from '../types'

export function CaseFormPage() {
  const { id } = useParams()
  const { t } = useTranslation('cases')
  return id ? <EditCase id={id} /> : (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <PageHeader title={t('new')} description={t('form.newDescription')} />
      <WithLists />
    </div>
  )
}

function EditCase({ id }: { id: string }) {
  const { t } = useTranslation('cases')
  const format = useFormat()
  return (
    <QueryView page query={useCase(id)} skeleton={<RowsSkeleton />}>
      {(courtCase) => (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
          <PageHeader title={t('edit')} description={courtCase.matter.title ? format.text(courtCase.matter.title) : undefined} />
          <WithLists key={courtCase.id} courtCase={courtCase} />
        </div>
      )}
    </QueryView>
  )
}

/** The lists come first, because a browser can only select a value it can find. */
function WithLists({ courtCase }: { courtCase?: CourtCase }) {
  const matters = useCaseMatters()
  return (
    <QueryView query={useCourtOptions()} skeleton={<RowsSkeleton />}>
      {(options) => (
        <QueryView query={matters} skeleton={<RowsSkeleton />}>
          {(rows) => <CaseForm courtCase={courtCase} options={options} matters={rows} />}
        </QueryView>
      )}
    </QueryView>
  )
}

function CaseForm({ courtCase, options, matters }: { courtCase?: CourtCase; options: CourtOptions; matters: CaseMatterOption[] }) {
  const { t } = useTranslation('cases')
  const format = useFormat()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const linked = matters.find((matter) => matter.id === params.get('matter'))
  const people = useConsultants().data
  const advocates = useAdvocateOptions().data
  const advocateChoices = useAdvocateChoices()
  const save = useSaveCase(courtCase?.id)
  const form = useForm({
    resolver: zodResolver(caseSchema),
    defaultValues: {
      ...caseDefaults(courtCase, linked?.id ?? ''),
      ...(linked && !courtCase && { consultant_id: linked.lead_id, opponent_ids: linked.opponents.map((o) => o.id) }),
    },
  })
  const { setValue } = form
  const matterId = useWatch({ control: form.control, name: 'matter_id' })
  // The opponents and the lead come from the matter.
  useFieldChange(form, (field, values) => {
    if (field !== 'matter_id') return
    const matter = matters.find((row) => row.id === values.matter_id)
    setValue('opponent_ids', matter?.opponents.map((o) => o.id) ?? [])
    setValue('consultant_id', matter?.lead_id ?? '')
  })

  const { allowLeave, prompt } = useUnsavedChanges(form.formState.isDirty)
  const { error, submit, pending } = useSubmit(form, async (values) => {
    const saved = await save.mutateAsync(values)
    allowLeave()
    toast.success(t(courtCase ? 'form.updated' : 'form.created'))
    void navigate(`/cases/${saved.id}`)
  })

  const named = (rows: { id: string; name: LocalizedText }[]) => rows.map(({ id, name }) => ({ value: id, label: format.text(name) }))
  const opponents = matters.find((matter) => matter.id === matterId)?.opponents ?? courtCase?.opponents ?? []
  return (
    <FormProvider {...form}>
      <FormPage
        submit={t(courtCase ? 'form.save' : 'form.create')}
        cancelTo={courtCase ? `/cases/${courtCase.id}` : linked ? `/matters/${linked.id}?tab=hearings` : '/cases'}
        pending={pending}
        error={error}
        onSubmit={submit}
      >
        <FieldGroup title={t('form.matterSection')}>
          {!courtCase && (
            <SelectField
              name="matter_id"
              label={t('form.matter')}
              hint={t('form.matterHint')}
              className="sm:col-span-2"
              options={matters.map((matter) => ({ value: matter.id, label: `${format.text(matter.title)} · ${format.text(matter.client)}` }))}
            />
          )}
          <ChoiceField
            name="client_role"
            label={t('overview.clientRole')}
            options={CLIENT_ROLES.map((value) => ({ value, label: t(`role.${value}`) }))}
          />
          {!matterId ? <p className="text-sm text-muted-foreground">{t('form.chooseMatter')}</p>
            : opponents.length > 0 ? <CheckboxGroup key={matterId} name="opponent_ids" label={t('form.opponents')} options={named(opponents)} />
            : (
              <p className="text-sm text-muted-foreground">
                {t('form.noOpponents')}{' '}
                <Link to={`/matters/${matterId}?tab=parties`} className="text-primary underline underline-offset-4">{t('form.addOpponent')}</Link>
              </p>
            )}
          <TextField name="opposing_counsel" label={t('overview.counsel')} optional />
          <MoneyField name="claim_amount" label={t('overview.claim')} optional />
        </FieldGroup>
        <FieldGroup title={t('form.courtSection')}>
          {!courtCase && (
            <SelectField name="level" label={t('form.level')} options={CASE_LEVELS.map((value) => ({ value, label: t(`level.${value}`) }))} />
          )}
          <SelectField name="type_id" label={t('overview.type')} options={named(options.case_types)} />
          <CourtFields courts={options.courts} />
          <TextField name="number" label={t('form.number')} hint={t('form.numberHint')} script="code" inputMode="numeric" optional />
          <TextField name="year" label={t('form.year')} script="code" inputMode="numeric" optional />
        </FieldGroup>
        <FieldGroup title={t('form.peopleSection')}>
          {courtCase && !courtCase.can_reassign ? (
            <div className="text-sm">
              <p className="font-medium">{t('list.consultant')}</p>
              <p className="mt-1.5">{format.text(courtCase.consultant.name)}</p>
              <p className="text-muted-foreground">{t('form.reassignHint')}</p>
            </div>
          ) : (
            <SelectField key={`people-${Boolean(people)}`} name="consultant_id" label={t('list.consultant')} options={named(people ?? [])} />
          )}
          {!courtCase && (
            <SelectField
              key={`advocates-${Boolean(advocates)}`}
              name="advocate_id"
              label={t('list.advocate')}
              optional
              options={advocateChoices(advocates ?? [])}
            />
          )}
        </FieldGroup>
      </FormPage>
      {prompt}
    </FormProvider>
  )
}
