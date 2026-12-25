import { ChevronDownIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { TASK_STATUSES, type TaskItem, type TaskStatus } from '../types'

/** Changes the status without dragging, for keyboards, touch screens and screen readers. */
export function TaskStatusMenu({
  task,
  compact = false,
  onSelect,
}: {
  task: Pick<TaskItem, 'id' | 'status' | 'can_edit'>
  compact?: boolean
  onSelect: (status: TaskStatus) => void
}) {
  const { t } = useTranslation('tasks')
  if (!task.can_edit) return null
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant={compact ? 'ghost' : 'outline'} size={compact ? 'xs' : 'default'} aria-label={compact ? t('moveOf', { id: task.id }) : undefined}>
          {t(compact ? 'move' : 'changeStatus')}
          <ChevronDownIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuLabel>{t('moveTo')}</DropdownMenuLabel>
        {TASK_STATUSES.filter((status) => status !== task.status).map((status) => (
          <DropdownMenuItem key={status} onSelect={() => onSelect(status)}>{t(`status.${status}`)}</DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
