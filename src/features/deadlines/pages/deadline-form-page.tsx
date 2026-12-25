import { zodResolver } from '@hookform/resolvers/zod'
import { FormProvider, useForm, useFormContext, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { ChoiceField, FieldGroup, SelectField, TextField } from '@/components/common/fields'
import { FormPage } from '@/components/common/form-page'
import { Notice } from '@/components/common/notice'
import { PageHeader } from '@/components/common/page-header'
import { EmptyState, ErrorState, QueryView } from '@/components/common/states'
import { useUnsavedChanges } from '@/components/common/use-unsaved-changes'
import { RowsSkeleton } from '@/components/common/widget'
import { useCaseChoices } from '@/features/cases/components/use-case-choices'
import { useCases } from '@/features/cases/hooks'
import type { CaseListItem } from '@/features/cases/types'
import { useConsultants } from '@/features/clients/hooks'
import { useDateText } from '@/lib/use-date-text'
import { useFieldChange } from '@/lib/use-field-change'
import { useFormat } from '@/lib/use-format'
import { useSubmit } from '@/lib/use-submit'
import { useCreateDeadline, useDeadlinePreview } from '../hooks'
import { deadlineSchema } from '../schemas'

export function DeadlineFormPage() {
  const { t } = useTranslation('deadlines')
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <PageHeader title={t('form.title')} description={t('form.description')} />
      <QueryView query={useCases({ per_page: 100 })} skeleton={<RowsSkeleton />}>
        {({ data }) => <DeadlineForm cases={data.filter((row) => row.status !== 'closed')} />}
      </QueryView>
    </div>
  )
}

function DeadlineForm({ cases }: { cases: CaseListItem[] }) {
  const { t } = useTranslation('deadlines')
  const format = useFormat()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const first = cases.find((row) => row.id === params.get('case'))
  const people = useConsultants().data
  const create = useCreateDeadline()
  const choices = useCaseChoices()
  const form = useForm({
    resolver: zodResolver(deadlineSchema),
    defaultValues: {
      case_id: first?.id ?? '', method: 'rule' as 'rule' | 'hand', trigger_on: '', rule_id: '', title: '', trigger: '', start_on: '', due_on: '',
      responsible_id: first?.consultant.id ?? '',
    },
  })
  const { setValue } = form
  const method = useWatch({ control: form.control, name: 'method' })
  useFieldChange(form, (field, values) => {
    if (field === 'case_id') setValue('responsible_id', cases.find((row) => row.id === values.case_id)?.consultant.id ?? '')
    if ((field === 'case_id' || field === 'trigger_on') && values.rule_id) setValue('rule_id', '')
  })

  const { allowLeave, prompt } = useUnsavedChanges(form.formState.isDirty)
  const { error, submit, pending } = useSubmit(form, async ({ method: chosen, rule_id, ...values }) => {
    const saved = await create.mutateAsync({ ...values, rule_id: chosen === 'rule' ? rule_id : '' })
    allowLeave()
    toast.success(t('form.created'))
    void navigate(`/deadlines/${saved.id}`)
  })
  return (
    <FormProvider {...form}>
      <FormPage submit={t('form.create')} cancelTo={first ? `/cases/${first.id}?tab=deadlines` : '/deadlines'} pending={pending} error={error} onSubmit={submit}>
        <FieldGroup title={t('page.details')}>
          <SelectField name="case_id" label={t('form.case')} options={choices(cases)} className="sm:col-span-2" />
          <div className="sm:col-span-2">
            <ChoiceField
              name="method"
              label={t('form.method')}
              options={[
                { value: 'rule', label: t('form.byRule'), hint: t('form.byRuleHint') },
                { value: 'hand', label: t('form.byHand'), hint: t('form.byHandHint') },
              ]}
            />
          </div>
          <TextField name="trigger_on" label={t('form.eventDate')} type="date" script="code" />
          <SelectField
            key={String(Boolean(people))}
            name="responsible_id"
            label={t('list.responsible')}
            options={(people ?? []).map(({ id, name }) => ({ value: id, label: format.text(name) }))}
          />
        </FieldGroup>
        {method === 'rule' ? <RuleFields /> : (
          <FieldGroup title={t('form.byHand')}>
            <TextField name="title" label={t('form.name')} />
            <TextField name="trigger" label={t('form.trigger')} />
            <TextField name="start_on" label={t('list.start')} type="date" script="code" />
            <TextField name="due_on" label={t('list.due')} type="date" script="code" />
          </FieldGroup>
        )}
      </FormPage>
      {prompt}
    </FormProvider>
  )
}

/** The rules that fit the case and the date, with the due date the API works out for each. */
function RuleFields() {
  const { t } = useTranslation('deadlines')
  const format = useFormat()
  const text = useDateText()
  const { control } = useFormContext<{ case_id: string; trigger_on: string }>()
  const [caseId, triggerOn] = useWatch({ control, name: ['case_id', 'trigger_on'] })
  const preview = useDeadlinePreview(caseId, triggerOn)
  const rules = preview.data ?? []
  return (
    <FieldGroup title={t('form.rule')}>
      <div className="grid gap-4 sm:col-span-2">
        <Notice tone="warning" title={t('demo')} />
        {!caseId || !triggerOn ? <p className="text-sm text-muted-foreground">{t('form.chooseFirst')}</p>
          : preview.isError ? <ErrorState error={preview.error} onRetry={() => void preview.refetch()} />
          : preview.data?.length === 0 ? <EmptyState title={t('form.noRules')} />
          : (
            <div className="[&_label]:basis-full">
              <ChoiceField
                name="rule_id"
                label={t('form.rule')}
                options={rules.map(({ rule, trigger, due_on }) => ({
                  value: rule.id,
                  label: t('form.ruleOption', { title: format.text(rule.title), event: format.text(trigger.name), date: text.date(due_on) }),
                  hint: `${t('page.days', { count: rule.days })} · ${format.text(rule.legal_reference)}`,
                }))}
              />
            </div>
          )}
      </div>
    </FieldGroup>
  )
}
