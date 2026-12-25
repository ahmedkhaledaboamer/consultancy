import { zodResolver } from '@hookform/resolvers/zod'
import { PlusIcon, Trash2Icon } from 'lucide-react'
import { FormProvider, useFieldArray, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { ChoiceField, SelectField, TextAreaField, TextField } from '@/components/common/fields'
import { FormDialog } from '@/components/common/form-dialog'
import { Button } from '@/components/ui/button'
import { useCourtOptions } from '@/features/cases/hooks'
import { useConsultants } from '@/features/clients/hooks'
import { useFormat } from '@/lib/use-format'
import { useSubmit } from '@/lib/use-submit'
import { useRecordOutcome } from '../hooks'
import { outcomeSchema, type OutcomeFormValues } from '../schemas'
import { HEARING_RESULTS, type Hearing } from '../types'
import { useClashCheck } from './use-clash-check'

const defaultValues: OutcomeFormValues = { result: '', decision: '', actions: [], next_date: '', next_time: '', next_type_id: '' }

export function OutcomeDialog({ hearing, onClose }: { hearing: Hearing; onClose: () => void }) {
  const { t } = useTranslation('hearings')
  const format = useFormat()
  const record = useRecordOutcome(hearing.id)
  const people = useConsultants().data ?? []
  const types = useCourtOptions().data?.hearing_types ?? []
  const form = useForm({ resolver: zodResolver(outcomeSchema), defaultValues })
  const actions = useFieldArray({ control: form.control, name: 'actions' })
  const result = useWatch({ control: form.control, name: 'result' })
  const { check, dialog } = useClashCheck()
  const { error, submit, pending } = useSubmit(form, async (values) => {
    let confirm_clash = false
    if (values.result !== 'judgment' && values.next_date) {
      const { goOn, confirmed } = await check({
        case_id: hearing.case.id,
        hearing_id: hearing.id,
        date: values.next_date,
        time: values.next_time,
        duration_minutes: String(hearing.duration_minutes),
        advocate_id: '',
        attendee_ids: hearing.attendees.map((person) => person.id),
      })
      if (!goOn) return
      confirm_clash = confirmed
    }
    await record.mutateAsync({ ...values, confirm_clash })
    toast.success(t('outcome.saved'))
    onClose()
  })
  return (
    <FormProvider {...form}>
      <FormDialog
        title={t('outcome.record')}
        submit={t('outcome.save')}
        dirty={form.formState.isDirty}
        pending={pending}
        error={error}
        onSubmit={submit}
        onClose={onClose}
      >
        <ChoiceField
          name="result"
          label={t('outcome.result')}
          options={HEARING_RESULTS.map((value) => ({ value, label: t(`result.${value}`), hint: t(`resultHint.${value}`) }))}
        />
        <TextAreaField name="decision" label={t('outcome.decision')} />
        {result && result !== 'judgment' && (
          <fieldset className="grid gap-3 rounded-lg border p-3">
            <legend className="contents"><span className="font-medium">{t('outcome.next')}</span></legend>
            <p className="-mt-2 text-muted-foreground">{t('outcome.nextHint')}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <TextField name="next_date" label={t('outcome.nextDate')} type="date" script="code" optional={result !== 'adjourned'} />
              <TextField name="next_time" label={t('outcome.nextTime')} type="time" script="code" optional={result !== 'adjourned'} />
            </div>
            <SelectField
              name="next_type_id"
              label={t('outcome.nextType')}
              optional
              options={types.map(({ id, name }) => ({ value: id, label: format.text(name) }))}
            />
          </fieldset>
        )}
        <fieldset className="grid gap-3">
          <legend className="mb-1 text-sm font-medium">{t('outcome.actions')}</legend>
          <p className="text-muted-foreground">{t('outcome.actionsHint')}</p>
          {actions.fields.map((row, i) => (
            <div key={row.id} className="grid gap-3 rounded-lg border p-3">
              <div className="flex items-end gap-2">
                <TextField name={`actions.${i}.title`} label={t('outcome.actionTitle', { number: i + 1 })} className="flex-1" />
                <Button type="button" variant="ghost" size="icon" aria-label={t('outcome.removeAction', { number: i + 1 })} onClick={() => actions.remove(i)}>
                  <Trash2Icon />
                </Button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <SelectField
                  name={`actions.${i}.assignee_id`}
                  label={t('outcome.assignee')}
                  options={people.map(({ id, name }) => ({ value: id, label: format.text(name) }))}
                />
                <TextField name={`actions.${i}.due_on`} label={t('outcome.dueOn')} type="date" script="code" />
              </div>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="justify-self-start"
            onClick={() => actions.append({ title: '', assignee_id: hearing.consultant.id, due_on: '' })}
          >
            <PlusIcon />
            {t('outcome.addAction')}
          </Button>
        </fieldset>
      </FormDialog>
      {dialog}
    </FormProvider>
  )
}
