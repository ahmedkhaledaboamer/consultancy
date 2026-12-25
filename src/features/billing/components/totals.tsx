import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Money } from '@/components/common/money'
import { cn } from '@/lib/utils'
import type { Totals } from '../types'

export function TotalsList({ totals, extra = [] }: { totals: Totals; extra?: { label: string; value: string; strong?: boolean }[] }) {
  const { t } = useTranslation('billing')
  const rows: { label: string; value: string; strong?: boolean }[] = [
    { label: t('totals.subtotal'), value: totals.subtotal },
    ...(totals.discount === '0.00' ? [] : [{ label: t('totals.discount'), value: totals.discount }]),
    { label: t('totals.net'), value: totals.net },
    { label: t('totals.vat'), value: totals.vat },
    { label: t('totals.total'), value: totals.total, strong: true },
    ...extra,
  ]
  return (
    <dl className="ms-auto grid max-w-sm gap-1.5 text-sm">
      {rows.map(({ label, value, strong }): ReactNode => (
        <div key={label} className={cn('flex justify-between gap-4', strong && 'border-t pt-1.5 text-base font-semibold')}>
          <dt className={cn(!strong && 'text-muted-foreground')}>{label}</dt>
          <dd><Money value={value} /></dd>
        </div>
      ))}
    </dl>
  )
}
