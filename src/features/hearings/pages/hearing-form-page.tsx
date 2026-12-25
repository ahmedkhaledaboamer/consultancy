import { zodResolver } from '@hookform/resolvers/zod'
import { PlusIcon, Trash2Icon } from 'lucide-react'
import { FormProvider, useFieldArray, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { CheckboxGroup } from '@/components/common/checkbox-group'
import { CheckboxField, FieldGroup, SelectField, TextAreaField, TextField } from '@/components/common/fields'
import { FormPage } from '@/components/common/form-page'
import { PageHeader } from '@/components/common/page-header'
import { QueryView } from '@/components/common/states'
import { useUnsavedChanges } from '@/components/common/use-unsaved-changes'
import { RowsSkeleton } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { useAdvocateOptions } from '@/features/advocates/hooks'
import type { AdvocateRef } from '@/features/advocates/types'
import { useAdvocateChoices } from '@/features/cases/components/use-advocate-options'
import { useCaseChoices } from '@/features/cases/components/use-case-choices'
import { useCases, useCourtOptions } from '@/features/cases/hooks'
import type { CaseListItem, CourtOptions } from '@/features/cases/types'
import type { Consultant } from '@/features/clients/api'
import { useConsultants } from '@/features/clients/hooks'
import { isDate } from '@/lib/dubai-time'
import type { LocalizedText } from '@/lib/types'
import { useFieldChange } from '@/lib/use-field-change'
import { useFormat } from '@/lib/use-format'
import { useSubmit } from '@/lib/use-submit'
import { useClashCheck } from '../components/use-clash-check'
import { useHearing, useSaveHearing } from '../hooks'
import { hearingDefaults, hearingSchema } from '../schemas'
import { DURATIONS, type Hearing } from '../types'

export function HearingFormPage() {
  const { id } = useParams()
  const { t } = useTranslation('hearings')
  return id ? <EditHearing id={id} /> : (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <PageHeader title={t('form.newTitle')} description={t('description')} />
      <WithLists />
    </div>
  )
}

function EditHearing({ id }: { id: string }) {
  const { t } = useTranslation('hearings')
  const format = useFormat()
  return (
    <QueryView page query={useHearing(id)} skeleton={<RowsSkeleton />}>
      {(hearing) => (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
          <PageHeader title={t('form.editTitle')} description={hearing.matter.title ? format.text(hearing.matter.title) : undefined} />
          <WithLists key={hearing.id} hearing={hearing} />
        </div>
      )}
    </QueryView>
  )
}

interface Lists {
  options: CourtOptions
  cases: CaseListItem[]
  advocates: AdvocateRef[]
  people: Consultant[]
}

/** The lists come first, because a browser can only select a value it can find. */
function WithLists({ hearing }: { hearing?: Hearing }) {
  const cases = useCases({ per_page: 100 })
  const advocates = useAdvocateOptions()
  const people = useConsultants()
  return (
    <QueryView query={useCourtOptions()} skeleton={<RowsSkeleton />}>
      {(options) => (
        <QueryView query={cases} skeleton={<RowsSkeleton />}>
          {(result) => (
            <QueryView query={advocates} skeleton={<RowsSkeleton />}>
              {(advocateRows) => (
                <QueryView query={people} skeleton={<RowsSkeleton />}>
                  {(staff) => <HearingForm hearing={hearing} options={options} cases={result.data} advocates={advocateRows} people={staff} />}
                </QueryView>
              )}
            </QueryView>
          )}
        </QueryView>
      )}
    </QueryView>
  )
}

function HearingForm({ hearing, options, cases, advocates, people }: Lists & { hearing?: Hearing }) {
  const { t } = useTranslation('hearings')
  const format = useFormat()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const caseChoices = useCaseChoices()
  const advocateChoices = useAdvocateChoices()
  const save = useSaveHearing(hearing?.id)

  const open = cases.filter((row) => ['filed', 'ongoing', 'reserved'].includes(row.status))
  const linked = open.find((row) => row.id === params.get('case'))
  const date = params.get('date')
  const form = useForm({
    resolver: zodResolver(hearingSchema),
    defaultValues: hearingDefaults(hearing, { row: linked, date: isDate(date) ? date : '' }, format.language),
  })
  const { control, setValue } = form
  const documents = useFieldArray({ control, name: 'required_documents' })
  // The court, the advocate and the consultant come from the case, and can be changed after.
  useFieldChange(form, (field, values) => {
    const row = field === 'case_id' && cases.find((c) => c.id === values.case_id)
    if (!row) return
    setValue('court_id', row.court.id)
    setValue('advocate_id', row.advocate?.id ?? '')
    setValue('attendee_ids', [row.consultant.id])
  })

  const { allowLeave, prompt } = useUnsavedChanges(form.formState.isDirty)
  const { check, dialog } = useClashCheck()
  const { error, submit, pending } = useSubmit(form, async (values) => {
    const { case_id, date: day, time, duration_minutes, advocate_id, attendee_ids } = values
    const { goOn, confirmed } = await check({
      case_id, hearing_id: hearing?.id, date: day, time, duration_minutes, advocate_id, attendee_ids,
    })
    if (!goOn) return
    const saved = await save.mutateAsync({ ...values, confirm_clash: confirmed })
    allowLeave()
    toast.success(t(hearing ? 'form.updated' : 'form.created'))
    void navigate(`/hearings/${saved.id}`)
  })

  const named = (rows: { id: string; name: LocalizedText }[]) => rows.map(({ id, name }) => ({ value: id, label: format.text(name) }))
  return (
    <FormProvider {...form}>
      <FormPage
        submit={t(hearing ? 'form.save' : 'form.create')}
        cancelTo={hearing ? `/hearings/${hearing.id}` : linked ? `/cases/${linked.id}?tab=hearings` : '/hearings'}
        pending={pending}
        error={error}
        onSubmit={submit}
      >
        <FieldGroup title={t('form.when')}>
          {!hearing && (
            <SelectField name="case_id" label={t('fields.case')} hint={t('form.noCases')} options={caseChoices(open)} className="sm:col-span-2" />
          )}
          <TextField name="date" label={t('fields.date')} type="date" script="code" />
          <TextField name="time" label={t('fields.time')} type="time" script="code" />
          <SelectField
            name="duration_minutes"
            label={t('fields.duration')}
            options={DURATIONS.map((minutes) => ({ value: String(minutes), label: t('minutes', { count: minutes }) }))}
          />
          <SelectField name="type_id" label={t('fields.type')} options={named(options.hearing_types)} />
          <SelectField name="court_id" label={t('fields.court')} options={named(options.courts)} className="sm:col-span-2" />
          <TextField name="room" label={t('fields.room')} hint={t('form.placeHint')} />
          <TextField name="video_link" label={t('fields.video')} script="code" />
        </FieldGroup>
        <FieldGroup title={t('form.who')}>
          <SelectField name="advocate_id" label={t('fields.advocate')} options={advocateChoices(advocates)} />
          <CheckboxGroup name="attendee_ids" label={t('fields.attendees')} options={named(people)} />
        </FieldGroup>
        <FieldGroup title={t('form.prepare')}>
          <TextAreaField name="notes" label={t('fields.notes')} optional className="sm:col-span-2" />
          <fieldset className="grid gap-3 sm:col-span-2">
            <legend className="mb-2 text-sm font-medium">{t('fields.documents')}</legend>
            {documents.fields.map((row, i) => (
              <div key={row.id} className="flex flex-wrap items-end gap-3">
                <TextField name={`required_documents.${i}.name`} label={t('fields.document', { number: i + 1 })} className="min-w-48 flex-1" />
                <div className="pb-1.5"><CheckboxField name={`required_documents.${i}.ready`} label={t('fields.ready')} /></div>
                <Button type="button" variant="ghost" size="icon" aria-label={t('fields.removeDocument', { number: i + 1 })} onClick={() => documents.remove(i)}>
                  <Trash2Icon />
                </Button>
              </div>
            ))}
            <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => documents.append({ name: '', ready: false })}>
              <PlusIcon />
              {t('fields.addDocument')}
            </Button>
          </fieldset>
        </FieldGroup>
      </FormPage>
      {dialog}
      {prompt}
    </FormProvider>
  )
}
