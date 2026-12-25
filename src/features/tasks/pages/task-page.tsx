import { zodResolver } from '@hookform/resolvers/zod'
import { LockIcon, PencilIcon, PlayIcon, XIcon } from 'lucide-react'
import { useState } from 'react'
import { FormProvider, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'
import { DetailsList } from '@/components/common/details-list'
import { TextAreaField } from '@/components/common/fields'
import { MatterLink } from '@/components/common/matter-link'
import { Ref } from '@/components/common/money'
import { QueryView } from '@/components/common/states'
import { RowsSkeleton, Widget } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { NativeSelect } from '@/components/ui/native-select'
import { useCan } from '@/features/auth/hooks'
import { FileKindIcon } from '@/features/documents/components/badges'
import { useDocuments } from '@/features/documents/hooks'
import type { DocumentItem } from '@/features/documents/types'
import { useTimerStart } from '@/features/time/components/use-timer-start'
import { applyServerErrors } from '@/lib/form-errors'
import { useApiErrorMessage } from '@/lib/use-form-errors'
import { useFormat } from '@/lib/use-format'
import { requiredText } from '@/lib/validation'
import { DueLabel, PriorityLabel, TaskStatusBadge } from '../components/badges'
import { TaskForm } from '../components/task-form'
import { TaskStatusMenu } from '../components/task-status-menu'
import { useAddComment, useAttachDocument, useChangeTaskStatus, useCheckItem, useDetachDocument, useTask } from '../hooks'
import type { TaskDetail } from '../types'

export function TaskPage() {
  const id = useParams().id!
  return (
    <QueryView page query={useTask(id)} skeleton={<RowsSkeleton />}>
      {(task) => <TaskView key={task.id} task={task} />}
    </QueryView>
  )
}

function TaskView({ task }: { task: TaskDetail }) {
  const { t } = useTranslation(['tasks', 'common'])
  const format = useFormat()
  const can = useCan()
  const errorMessage = useApiErrorMessage()
  const change = useChangeTaskStatus()
  const timer = useTimerStart()
  const [editing, setEditing] = useState(false)
  const description = format.text(task.description)
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <header className="grid gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm text-muted-foreground"><Ref>{task.id}</Ref></p>
            <h1 className="text-2xl font-semibold text-balance">{format.text(task.title)}</h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <TaskStatusMenu
              task={task}
              onSelect={(status) => change.mutate({ id: task.id, status }, { onError: (error) => toast.error(errorMessage(error)) })}
            />
            {task.can_edit && <Button variant="outline" onClick={() => setEditing(true)}><PencilIcon />{t('common:actions.edit')}</Button>}
            {can('time.record') && task.can_edit && !task.matter.restricted && (
              <Button
                disabled={timer.pending}
                onClick={() => timer.start({ matter_id: task.matter.id!, task_id: task.id, description: format.text(task.title), billable: true })}
              >
                <PlayIcon className="rtl:-scale-x-100" />{t('detail.startTimer')}
              </Button>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
          <TaskStatusBadge status={task.status} />
          <PriorityLabel priority={task.priority} />
          <DueLabel task={task} />
        </div>
      </header>
      <div className="grid items-start gap-4 lg:gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="grid min-w-0 gap-4 lg:gap-6">
          <Checklist task={task} />
          <Comments task={task} />
        </div>
        <div className="grid min-w-0 gap-4 lg:gap-6">
          <Widget title={t('detail.details')}>
            <DetailsList
              items={[
                { label: t('fields.description'), value: description && <span className="whitespace-pre-line"><bdi>{description}</bdi></span>, wide: true },
                { label: t('fields.matter'), value: <MatterLink matter={task.matter} />, wide: true },
                { label: t('fields.client'), value: task.client && format.text(task.client) },
                { label: t('fields.assignee'), value: format.text(task.assignee.name) },
                { label: t('fields.createdBy'), value: format.text(task.created_by.name) },
                { label: t('fields.created'), value: format.date(task.created_at) },
                ...(task.completed_at ? [{ label: t('fields.completed'), value: format.dateTimeFull(task.completed_at) }] : []),
              ]}
            />
          </Widget>
          <Attachments task={task} />
        </div>
      </div>
      {editing && <TaskForm task={task} onClose={() => setEditing(false)} />}
      {timer.dialog}
    </div>
  )
}

function Checklist({ task }: { task: TaskDetail }) {
  const { t } = useTranslation('tasks')
  const format = useFormat()
  const errorMessage = useApiErrorMessage()
  const check = useCheckItem(task.id)
  const done = task.checklist.filter((item) => item.done).length
  return (
    <Widget title={t('fields.checklist')} description={task.checklist.length > 0 ? t('checklistDone', { done, total: task.checklist.length }) : undefined}>
      {task.checklist.length === 0 ? (
        <p className="px-4 pb-4 text-sm text-muted-foreground">{t('detail.noChecklist')}</p>
      ) : (
        <ul className="divide-y border-t text-sm">
          {task.checklist.map((item) => {
            // Shows the new mark at once, before the answer arrives.
            const checked = check.isPending && check.variables.item === item.id ? check.variables.done : item.done
            return (
              <li key={item.id}>
                <label className="flex items-start gap-2.5 px-4 py-2.5">
                  <Checkbox
                    className="mt-0.5"
                    checked={checked}
                    disabled={!task.can_edit}
                    onChange={(event) =>
                      check.mutate({ item: item.id, done: event.target.checked }, { onError: (error) => toast.error(errorMessage(error)) })}
                  />
                  <span className={checked ? 'text-muted-foreground line-through' : undefined}>{format.text(item.text)}</span>
                </label>
              </li>
            )
          })}
        </ul>
      )}
    </Widget>
  )
}

const commentSchema = z.object({ text: requiredText })

function Comments({ task }: { task: TaskDetail }) {
  const { t } = useTranslation('tasks')
  const format = useFormat()
  const errorMessage = useApiErrorMessage()
  const add = useAddComment(task.id)
  const form = useForm({ resolver: zodResolver(commentSchema), defaultValues: { text: '' } })
  const submit = form.handleSubmit(async ({ text }) => {
    try {
      await add.mutateAsync(text)
      form.reset()
    } catch (error) {
      if (!applyServerErrors(form, error)) toast.error(errorMessage(error))
    }
  })
  return (
    <Widget title={t('detail.comments')}>
      {task.comments.length === 0 ? (
        <p className="px-4 pb-4 text-sm text-muted-foreground">{t('detail.noComments')}</p>
      ) : (
        <ol className="divide-y border-t text-sm">
          {task.comments.map((comment) => (
            <li key={comment.id} className="grid gap-1 px-4 py-3">
              <p className="flex flex-wrap justify-between gap-x-4">
                <span className="font-medium">{format.text(comment.by.name)}</span>
                <time dateTime={comment.created_at} className="text-muted-foreground">{format.dateTimeFull(comment.created_at)}</time>
              </p>
              <p className="whitespace-pre-line"><bdi>{format.text(comment.text)}</bdi></p>
            </li>
          ))}
        </ol>
      )}
      {task.can_edit && (
        <FormProvider {...form}>
          <form noValidate onSubmit={(event) => void submit(event)} className="grid gap-2 border-t p-4">
            <TextAreaField name="text" label={t('detail.comment')} />
            <div><Button type="submit" variant="outline" disabled={form.formState.isSubmitting}>{t('detail.send')}</Button></div>
          </form>
        </FormProvider>
      )}
    </Widget>
  )
}

function Attachments({ task }: { task: TaskDetail }) {
  const { t } = useTranslation(['tasks', 'documents'])
  const format = useFormat()
  const can = useCan()
  const errorMessage = useApiErrorMessage()
  const attach = useAttachDocument(task.id)
  const detach = useDetachDocument(task.id)
  const [chosen, setChosen] = useState('')
  const canAttach = task.can_edit && !task.matter.restricted && can('documents.view')
  const documents = useDocuments({ matter: task.matter.id ?? undefined, per_page: 100, sort: 'title' }, canAttach)
  const free = (documents.data?.data ?? []).filter(
    (document): document is DocumentItem => !document.restricted && !task.attachments.some((attachment) => attachment.id === document.id),
  )
  const report = (error: unknown) => toast.error(errorMessage(error))
  return (
    <Widget title={t('detail.attachments')}>
      {task.attachments.length === 0 ? (
        <p className="px-4 pb-4 text-sm text-muted-foreground">{t('detail.noAttachments')}</p>
      ) : (
        <ul className="divide-y border-t text-sm">
          {task.attachments.map((attachment) => (
            <li key={attachment.id} className="flex items-center gap-2 px-4 py-2">
              {attachment.restricted ? (
                <span className="flex min-w-0 flex-1 items-center gap-2 text-muted-foreground"><LockIcon aria-hidden className="size-4" />{t('documents:restricted')}</span>
              ) : (
                <>
                  <FileKindIcon kind={attachment.kind} />
                  <Link to={`/documents/${attachment.id}`} className="min-w-0 flex-1 font-medium underline-offset-4 hover:underline">{format.text(attachment.title)}</Link>
                  {task.can_edit && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      disabled={detach.isPending}
                      aria-label={t('detail.detach', { title: format.text(attachment.title) })}
                      onClick={() => detach.mutate(attachment.id, { onSuccess: () => toast.success(t('detail.detached')), onError: report })}
                    >
                      <XIcon />
                    </Button>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {canAttach && documents.data && (
        <div className="border-t p-4 text-sm">
          {free.length === 0 ? (
            <p className="text-muted-foreground">{t('detail.nothingToAttach')}</p>
          ) : (
            <form
              className="flex gap-2"
              onSubmit={(event) => {
                event.preventDefault()
                attach.mutate(chosen, {
                  onSuccess: () => {
                    setChosen('')
                    toast.success(t('detail.attached'))
                  },
                  onError: report,
                })
              }}
            >
              <NativeSelect aria-label={t('detail.attach')} value={chosen} onChange={(event) => setChosen(event.target.value)} className="min-w-0 flex-1">
                <option value="">{t('detail.attach')}</option>
                {free.map((document) => <option key={document.id} value={document.id}>{format.text(document.title)}</option>)}
              </NativeSelect>
              <Button type="submit" variant="outline" disabled={!chosen || attach.isPending}>{t('detail.attachAction')}</Button>
            </form>
          )}
        </div>
      )}
    </Widget>
  )
}
