import { ListChecksIcon, MessageSquareIcon, PaperclipIcon, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { MatterName } from '@/components/common/matter-link'
import { Ref } from '@/components/common/money'
import { useFormat } from '@/lib/use-format'
import { cn } from '@/lib/utils'
import type { TaskColumn, TaskItem, TaskStatus } from '../types'
import { DueLabel, PriorityLabel } from './badges'
import { TaskStatusMenu } from './task-status-menu'

export function TaskBoard({
  columns,
  busy,
  withMatter,
  onMove,
}: {
  columns: TaskColumn[]
  busy: boolean
  withMatter: boolean
  onMove: (task: TaskItem, status: TaskStatus) => void
}) {
  const { t } = useTranslation('tasks')
  const [dragged, setDragged] = useState<TaskItem>()
  const [over, setOver] = useState<TaskStatus>()
  const stop = () => {
    setDragged(undefined)
    setOver(undefined)
  }
  return (
    <div
      role="region"
      aria-label={t('board.label')}
      // The board scrolls sideways inside its own box, so it must be reachable by keyboard.
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={0}
      className={cn('flex snap-x scroll-px-3 items-start gap-3 overflow-x-auto p-3 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset', busy && 'opacity-60')}
    >
      {columns.map((column) => {
        const accepts = dragged !== undefined && dragged.status !== column.status
        return (
          // Dragging is only a shortcut: the menu on every card does the same by keyboard and touch.
          // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
          <section
            key={column.status}
            aria-label={t(`status.${column.status}`)}
            data-status={column.status}
            onDragOver={(event) => {
              if (!accepts) return
              event.preventDefault()
              setOver(column.status)
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(undefined)
            }}
            onDrop={(event) => {
              event.preventDefault()
              if (dragged && accepts) onMove(dragged, column.status)
              stop()
            }}
            className={cn(
              'w-[17rem] shrink-0 snap-start rounded-lg border border-transparent bg-muted lg:w-auto lg:min-w-52 lg:flex-1',
              accepts && 'border-dashed border-input',
              over === column.status && 'border-solid border-ring bg-accent',
            )}
          >
            <h2 className="flex items-center justify-between px-3 py-2.5 text-sm font-medium">
              {t(`status.${column.status}`)}
              <span className="font-normal text-muted-foreground tabular-nums">{column.total}</span>
            </h2>
            {column.tasks.length === 0 ? (
              <p className="px-3 pb-4 text-sm text-muted-foreground">{t('board.empty')}</p>
            ) : (
              <ul className="grid max-h-[65svh] gap-2 overflow-y-auto px-2 pb-2">
                {column.tasks.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    withMatter={withMatter}
                    dragging={dragged?.id === task.id}
                    onDragStart={() => setDragged(task)}
                    onDragEnd={stop}
                    onMove={(status) => onMove(task, status)}
                  />
                ))}
                {column.total > column.tasks.length && (
                  <li className="px-1 text-sm text-muted-foreground">{t('board.more', { count: column.total - column.tasks.length })}</li>
                )}
              </ul>
            )}
          </section>
        )
      })}
    </div>
  )
}

function Count({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: string }) {
  return (
    <span className="inline-flex items-center gap-1">
      <Icon role="img" aria-label={label} className="size-3.5" />
      <span aria-hidden className="tabular-nums">{children}</span>
    </span>
  )
}

export function TaskCounts({ task }: { task: TaskItem }) {
  const { t } = useTranslation('tasks')
  const { checklist, comments, attachments } = task
  if (checklist.total + comments + attachments === 0) return null
  return (
    <span className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
      {checklist.total > 0 && <Count icon={ListChecksIcon} label={t('checklistDone', checklist)}>{`${checklist.done}/${checklist.total}`}</Count>}
      {comments > 0 && <Count icon={MessageSquareIcon} label={t('comments', { count: comments })}>{String(comments)}</Count>}
      {attachments > 0 && <Count icon={PaperclipIcon} label={t('attachments', { count: attachments })}>{String(attachments)}</Count>}
    </span>
  )
}

function TaskCard({
  task, withMatter, dragging, onDragStart, onDragEnd, onMove,
}: {
  task: TaskItem
  withMatter: boolean
  dragging: boolean
  onDragStart: () => void
  onDragEnd: () => void
  onMove: (status: TaskStatus) => void
}) {
  const format = useFormat()
  return (
    // The menu below is the accessible way to move a card.
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <li
      draggable={task.can_edit}
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = 'move'
        event.dataTransfer.setData('text/plain', task.id)
        onDragStart()
      }}
      onDragEnd={onDragEnd}
      className={cn('grid gap-1.5 rounded-md border bg-card p-3 text-sm', task.can_edit && 'cursor-grab', dragging && 'opacity-50')}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-2 text-xs text-muted-foreground">
        <Ref>{task.id}</Ref>
        <PriorityLabel priority={task.priority} />
      </div>
      <Link to={`/tasks/${task.id}`} draggable={false} className="font-medium underline-offset-4 hover:underline">{format.text(task.title)}</Link>
      {withMatter && <p className="text-muted-foreground"><MatterName matter={task.matter} /></p>}
      <DueLabel task={task} />
      <TaskCounts task={task} />
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">{format.text(task.assignee.name)}</p>
        <TaskStatusMenu task={task} compact onSelect={onMove} />
      </div>
    </li>
  )
}
