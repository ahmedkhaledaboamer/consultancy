import { useFormContext, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { CheckboxField, SelectField, TextAreaField } from '@/components/common/fields'
import { MatterField } from '@/features/matters/components/matter-fields'
import { useTasks } from '@/features/tasks/hooks'
import { useFormat } from '@/lib/use-format'
import { useRate } from '../hooks'

/** Matter, task, description and the billable flag, for the timer and for manual entries. */
export function WorkFields() {
  const { t } = useTranslation('time')
  const format = useFormat()
  const { control, setValue } = useFormContext<{ matter_id: string; task_id: string; billable: boolean }>()
  const [matter, billable] = useWatch({ control, name: ['matter_id', 'billable'] })
  const tasks = useTasks({ matter, per_page: 100, sort: 'title' }, matter !== '')
  const rate = useRate(matter)
  const options = matter ? (tasks.data?.data ?? []).map(({ id, title }) => ({ value: id, label: format.text(title) })) : []
  return (
    <>
      <MatterField openOnly onChange={() => setValue('task_id', '')} />
      <SelectField key={`${matter}-${options.length}`} name="task_id" label={t('fields.task')} optional disabled={!matter} options={options} />
      <TextAreaField name="description" label={t('fields.description')} />
      <CheckboxField name="billable" label={t('fields.billable')} hint={t('fields.billableHint')} />
      {matter && billable && rate.data && (
        <p className="flex flex-wrap justify-between gap-x-4 rounded-lg bg-muted px-3 py-2 text-sm">
          <span className="text-muted-foreground">{t('fields.rate')} ({t(`rate.${rate.data.source}`)})</span>
          <span className="font-medium">{t('rate.value', { rate: format.money(rate.data.rate) })}</span>
        </p>
      )}
    </>
  )
}
