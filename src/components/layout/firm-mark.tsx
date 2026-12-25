import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'

export function FirmMark({ compact = false, className }: { compact?: boolean; className?: string }) {
  const { t } = useTranslation()
  return (
    <span className={cn('flex items-center gap-2.5', className)}>
      {/* The full logo has dark lettering that disappears on navy, so the name is set as text. */}
      <img src="/emblem-small.png" alt="" width={192} height={100} className={cn('h-auto shrink-0', compact ? 'w-12' : 'w-14')} />
      <span className={cn('leading-tight font-semibold', compact && 'sr-only')}>{t('firm.name')}</span>
    </span>
  )
}
