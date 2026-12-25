import { CalendarIcon, ChevronDownIcon, ChevronsUpIcon, ChevronUpIcon, ClockAlertIcon, EqualIcon, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { StatusBadge, type Tone } from '@/components/common/status-badge'
import { useFormat } from '@/lib/use-format'
import { cn } from '@/lib/utils'
import type { TaskItem, TaskPriority, TaskStatus } from '../types'

const TONES: Record<TaskStatus, Tone> = { todo: 'neutral', in_progress: 'warning', in_review: 'warning', done: 'success' }

export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  const { t } = useTranslation('tasks')
  return <StatusBadge tone={TONES[status]}>{t(`status.${status}`)}</StatusBadge>
}

const PRIORITIES: Record<TaskPriority, { icon: LucideIcon; className: string }> = {
  low: { icon: ChevronDownIcon, className: 'text-muted-foreground' },
  normal: { icon: EqualIcon, className: 'text-muted-foreground' },
  high: { icon: ChevronUpIcon, className: 'text-warning' },
  urgent: { icon: ChevronsUpIcon, className: 'text-destructive' },
}

export function PriorityLabel({ priority }: { priority: TaskPriority }) {
  const { t } = useTranslation('tasks')
  const { icon: Icon, className } = PRIORITIES[priority]
  return (
    <span className={cn('inline-flex items-center gap-1 whitespace-nowrap', className)}>
      <Icon aria-hidden className="size-3.5" />
      {t(`priority.${priority}`)}
    </span>
  )
}

/** The due date, with a clear mark when it is today or has passed. */
export function DueLabel({ task }: { task: Pick<TaskItem, 'due' | 'due_on'> }) {
  const { t } = useTranslation('tasks')
  const format = useFormat()
  if (!task.due_on) return <span className="text-muted-foreground">{t('due.none')}</span>
  const { state, days_overdue } = task.due
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {state !== 'overdue' && state !== 'today' && <CalendarIcon aria-hidden className="size-3.5 text-muted-foreground" />}
      <span className="whitespace-nowrap">{format.date(task.due_on)}</span>
      {state === 'overdue' && <StatusBadge tone="danger" icon={ClockAlertIcon}>{t('due.overdue', { count: days_overdue })}</StatusBadge>}
      {state === 'today' && <StatusBadge tone="warning" icon={ClockAlertIcon}>{t('due.today')}</StatusBadge>}
    </span>
  )
}
