import { ChevronDownIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { MatterListItem, MatterStatus } from '../types'

/** Changes the status without dragging, for keyboards, touch screens and screen readers. */
export function StatusMenu({
  matter,
  onSelect,
  compact = false,
  disabled = false,
}: {
  matter: Pick<MatterListItem, 'id' | 'allowed_statuses'>
  onSelect: (status: MatterStatus) => void
  compact?: boolean
  disabled?: boolean
}) {
  const { t } = useTranslation('matters')
  if (matter.allowed_statuses.length === 0) return null
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant={compact ? 'ghost' : 'outline'}
          size={compact ? 'xs' : 'default'}
          disabled={disabled}
          aria-label={compact ? t('changeStatusOf', { id: matter.id }) : undefined}
        >
          {t(compact ? 'move' : 'changeStatus')}
          <ChevronDownIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuLabel>{t('moveTo')}</DropdownMenuLabel>
        {matter.allowed_statuses.map((status) => (
          <DropdownMenuItem key={status} onSelect={() => onSelect(status)}>
            {t(`status.${status}`)}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
