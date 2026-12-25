import { zodResolver } from '@hookform/resolvers/zod'
import { FormProvider, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { SelectField, TextField } from '@/components/common/fields'
import { FormDialog } from '@/components/common/form-dialog'
import { Notice } from '@/components/common/notice'
import type { CourtOptions, NamedOption } from '@/features/cases/types'
import { useFormat } from '@/lib/use-format'
import { useSubmit } from '@/lib/use-submit'
import { useSaveRule } from '../hooks'
import { ruleDefaults, ruleSchema } from '../schemas'
import type { DeadlineRule } from '../types'

export function RuleDialog({ rule, options, onClose }: { rule?: DeadlineRule; options: CourtOptions; onClose: () => void }) {
  const { t } = useTranslation('deadlines')
  const format = useFormat()
  const save = useSaveRule(rule?.id)
  const form = useForm({ resolver: zodResolver(ruleSchema), defaultValues: ruleDefaults(rule, format.language) })
  const { error, submit, pending } = useSubmit(form, async (values) => {
    await save.mutateAsync(values)
    toast.success(t('rules.saved'))
    onClose()
  })
  const choices = (rows: NamedOption[]) => rows.map(({ id, name }) => ({ value: id, label: format.text(name) }))
  return (
    <FormProvider {...form}>
      <FormDialog
        title={t(rule ? 'rules.editTitle' : 'rules.new')}
        description={t('rules.description')}
        submit={t('rules.save')}
        dirty={form.formState.isDirty}
        pending={pending}
        error={error}
        onSubmit={submit}
        onClose={onClose}
      >
        <Notice tone="warning" title={t('demo')} />
        <TextField name="title_en" label={t('rules.titleEn')} script="english" />
        <TextField name="title_ar" label={t('rules.titleAr')} script="arabic" />
        <SelectField name="event_id" label={t('rules.event')} options={choices(options.trigger_events)} />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField name="court_type_id" label={t('rules.courtType')} options={choices(options.court_types)} />
          <TextField name="days" label={t('rules.days')} script="code" inputMode="numeric" />
        </div>
        <TextField name="legal_reference" label={t('rules.reference')} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField name="effective_from" label={t('rules.from')} type="date" script="code" />
          <TextField name="effective_to" label={t('rules.to')} type="date" script="code" optional />
        </div>
      </FormDialog>
    </FormProvider>
  )
}
