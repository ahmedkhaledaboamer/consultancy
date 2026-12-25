import { zodResolver } from '@hookform/resolvers/zod'
import { FormProvider, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'
import { CheckboxField, FieldGroup, SelectField } from '@/components/common/fields'
import { QueryView } from '@/components/common/states'
import { RowsSkeleton } from '@/components/common/widget'
import type { Consultant } from '@/features/clients/api'
import { useConsultants } from '@/features/clients/hooks'
import { useFormat } from '@/lib/use-format'
import { requiredText } from '@/lib/validation'
import { StepFrame } from './step-frame'
import type { StepProps } from './steps'
import { useStepForm } from './use-step-form'

const schema = z.object({ lead_id: requiredText, team_ids: z.array(z.string()), confidential: z.boolean() })

export function TeamStep(props: StepProps) {
  // The form needs the list of people first, because a browser can only select a value it can find.
  return (
    <QueryView query={useConsultants()} skeleton={<RowsSkeleton />}>
      {(people) => <TeamForm {...props} people={people} />}
    </QueryView>
  )
}

function TeamForm({ matter, people, onBack, ...actions }: StepProps & { people: Consultant[] }) {
  const { t } = useTranslation('matters')
  const format = useFormat()
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      lead_id: matter.lead.id,
      team_ids: matter.team.map((member) => member.id),
      confidential: matter.confidential,
    },
  })
  const lead = useWatch({ control: form.control, name: 'lead_id' })
  const { prompt, ...step } = useStepForm({ matter, form, toInput: (values) => values, ...actions })
  return (
    <FormProvider {...form}>
      <StepFrame {...step} isDraft={matter.status === 'draft'} onBack={onBack}>
        <FieldGroup title={t('steps.team')}>
          <SelectField
            name="lead_id"
            label={t('list.lead')}
            options={people.map(({ id, name }) => ({ value: id, label: format.text(name) }))}
          />
          <fieldset className="grid gap-2.5 sm:col-span-2">
            <legend className="mb-2.5 text-sm font-medium">{t('team.members')}</legend>
            {people
              .filter((person) => person.id !== lead)
              .map((person) => (
                <CheckboxField key={person.id} name="team_ids" value={person.id} label={format.text(person.name)} hint={format.text(person.title)} />
              ))}
          </fieldset>
        </FieldGroup>
        <FieldGroup title={t('team.access')}>
          <div className="sm:col-span-2">
            <CheckboxField name="confidential" label={t('team.confidential')} hint={t('team.confidentialHint')} />
          </div>
        </FieldGroup>
      </StepFrame>
      {prompt}
    </FormProvider>
  )
}
