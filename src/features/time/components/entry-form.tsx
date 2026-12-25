import { zodResolver } from '@hookform/resolvers/zod'
import { FormProvider, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { TextField } from '@/components/common/fields'
import { FormDialog } from '@/components/common/form-dialog'
import { Note } from '@/components/common/note'
import { useFormSubmit } from '@/lib/use-form-submit'
import { useFormat } from '@/lib/use-format'
import { dubaiToday } from '@/lib/today'
import { useSaveEntry } from '../hooks'
import { entrySchema } from '../schemas'
import type { TimeEntry } from '../types'
import { WorkFields } from './work-fields'

export interface NewEntry {
  matter_id?: string
  task_id?: string
  date?: string
}

export function EntryForm({ entry, initial = {}, onClose }: { entry?: TimeEntry; initial?: NewEntry; onClose: () => void }) {
  const { t } = useTranslation('time')
  const format = useFormat()
  const save = useSaveEntry(entry?.id)
  const form = useForm({
    resolver: zodResolver(entrySchema),
    defaultValues: {
      matter_id: entry?.matter.id ?? initial.matter_id ?? '',
      task_id: entry?.task?.id ?? initial.task_id ?? '',
      date: entry?.date ?? initial.date ?? dubaiToday(),
      duration: entry?.duration ?? '',
      description: entry?.description ? format.text(entry.description) : '',
      billable: entry?.billable ?? true,
    },
  })
  const dialog = useFormSubmit(
    form,
    async (values) => {
      await save.mutateAsync(values)
      toast.success(t('entry.saved'))
    },
    onClose,
  )
  return (
    <FormProvider {...form}>
      <FormDialog title={t(entry ? 'entry.edit' : 'entry.add')} submit={t('entry.save')} {...dialog} onClose={onClose}>
        {entry?.rejection && (
          <Note tone="warning">{t('entry.rejectedBy', { name: format.text(entry.rejection.by.name), reason: format.text(entry.rejection.reason) })}</Note>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField name="date" label={t('fields.date')} type="date" script="code" />
          <TextField name="duration" label={t('fields.duration')} hint={t('fields.durationHint')} script="code" />
        </div>
        <WorkFields />
      </FormDialog>
    </FormProvider>
  )
}
