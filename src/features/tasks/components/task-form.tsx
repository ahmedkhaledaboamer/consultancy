import { zodResolver } from '@hookform/resolvers/zod'
import { PlusIcon, XIcon } from 'lucide-react'
import { FormProvider, useFieldArray, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { SelectField, TextAreaField, TextField } from '@/components/common/fields'
import { FormDialog } from '@/components/common/form-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useUser } from '@/features/auth/hooks'
import { MatterField } from '@/features/matters/components/matter-fields'
import { useFormSubmit } from '@/lib/use-form-submit'
import { useFormat } from '@/lib/use-format'
import { optionalDate, requiredText, text } from '@/lib/validation'
import { useAssignees, useSaveTask } from '../hooks'
import { TASK_PRIORITIES, type TaskDetail } from '../types'

const schema = z.object({
  title: requiredText,
  description: text,
  matter_id: requiredText,
  assignee_id: requiredText,
  priority: z.enum(TASK_PRIORITIES),
  due_on: optionalDate,
  checklist: z.array(z.object({ item: z.string(), text, done: z.boolean() })),
})

/** Creates a task, or changes one. A task stays on the matter it was made for. */
export function TaskForm({ task, matterId, onClose }: { task?: TaskDetail; matterId?: string; onClose: () => void }) {
  const { t } = useTranslation(['tasks', 'common'])
  const format = useFormat()
  const user = useUser()
  const save = useSaveTask(task?.id)
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      title: task ? format.text(task.title) : '',
      description: task ? format.text(task.description) : '',
      matter_id: task?.matter.id ?? matterId ?? '',
      assignee_id: task?.assignee.id ?? user.id,
      priority: task?.priority ?? 'normal',
      due_on: task?.due_on ?? '',
      checklist: (task?.checklist ?? []).map((item) => ({ item: item.id, text: format.text(item.text), done: item.done })),
    },
  })
  const { fields, append, remove } = useFieldArray({ control: form.control, name: 'checklist' })
  const matter = useWatch({ control: form.control, name: 'matter_id' })
  const assignees = useAssignees(matter)
  // Somebody without this matter, such as the user who is creating the task, is not on the list.
  const options = (assignees.data ?? []).map(({ id, name }) => ({ value: id, label: format.text(name) }))
  const dialog = useFormSubmit(
    form,
    async ({ checklist, ...values }) => {
      await save.mutateAsync({
        ...values,
        checklist: checklist.filter((row) => row.text).map((row) => ({ id: row.item || undefined, text: row.text, done: row.done })),
      })
      toast.success(t(task ? 'form.saved' : 'form.created'))
    },
    onClose,
  )
  return (
    <FormProvider {...form}>
      <FormDialog title={t(task ? 'edit' : 'form.newTitle')} submit={t(task ? 'common:actions.save' : 'form.create')} {...dialog} onClose={onClose}>
        <TextField name="title" label={t('fields.title')} />
        {!task && !matterId && <MatterField openOnly />}
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            key={options.length}
            name="assignee_id"
            label={t('fields.assignee')}
            hint={t(matter ? 'form.assigneeHint' : 'form.chooseMatter')}
            disabled={!matter}
            options={options}
            className="sm:col-span-2"
          />
          <SelectField name="priority" label={t('fields.priority')} options={TASK_PRIORITIES.map((value) => ({ value, label: t(`priority.${value}`) }))} />
          <TextField name="due_on" label={t('fields.due')} type="date" script="code" optional />
        </div>
        <TextAreaField name="description" label={t('fields.description')} optional />
        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm leading-none font-medium">{t('fields.checklist')}</legend>
          {fields.map((field, index) => (
            <div key={field.id} className="flex gap-2">
              <Input dir="auto" aria-label={t('form.item', { number: index + 1 })} {...form.register(`checklist.${index}.text`)} />
              <Button type="button" variant="ghost" size="icon" aria-label={t('form.removeItem', { number: index + 1 })} onClick={() => remove(index)}>
                <XIcon />
              </Button>
            </div>
          ))}
          <div>
            <Button type="button" variant="outline" size="sm" onClick={() => append({ item: '', text: '', done: false })}>
              <PlusIcon />{t('form.addItem')}
            </Button>
          </div>
        </fieldset>
      </FormDialog>
    </FormProvider>
  )
}
