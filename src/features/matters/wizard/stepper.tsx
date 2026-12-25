import { CheckIcon } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'
import { useFormat } from '@/lib/use-format'
import { cn } from '@/lib/utils'
import type { Matter } from '../types'
import { isReachable, STEPS, type Step } from './steps'

export function Stepper({ current, matter, onOpen }: { current: Step; matter?: Matter; onOpen?: (step: Step) => void }) {
  const { t } = useTranslation('matters')
  const format = useFormat()
  const heading = useRef<HTMLHeadingElement>(null)
  // The first step opens a new page, so it says that the user is on the way through the wizard.
  const continued = (useLocation().state as { continued?: boolean } | null)?.continued ?? false
  const previous = useRef(continued ? undefined : current)
  const position = STEPS.indexOf(current)

  // Moves focus to the new step, so keyboard and screen reader users start at its top.
  useEffect(() => {
    if (previous.current !== current) heading.current?.focus()
    previous.current = current
  }, [current])

  return (
    <div className="grid gap-3">
      <nav aria-label={t('wizard.steps')}>
        <ol className="flex gap-1 sm:gap-2">
          {STEPS.map((step, index) => {
            const reachable = matter !== undefined && step !== current && isReachable(step, matter)
            return (
              <li key={step} className="min-w-0 flex-1">
                <button
                  type="button"
                  disabled={!reachable}
                  aria-current={step === current ? 'step' : undefined}
                  aria-label={t(`steps.${step}`)}
                  onClick={() => onOpen?.(step)}
                  className={cn(
                    'flex w-full items-center gap-1.5 border-t-3 pt-2 text-start text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default',
                    index <= position ? 'border-primary' : 'border-border',
                    step === current ? 'font-medium' : 'text-muted-foreground',
                    reachable && 'hover:text-foreground',
                  )}
                >
                  {index < position ? (
                    <CheckIcon aria-hidden className="size-4 shrink-0" />
                  ) : (
                    <span aria-hidden className="tabular-nums">{format.number(index + 1)}</span>
                  )}
                  <span aria-hidden className="truncate max-lg:hidden">{t(`steps.${step}`)}</span>
                </button>
              </li>
            )
          })}
        </ol>
      </nav>
      <h2 ref={heading} tabIndex={-1} className="text-lg font-semibold outline-none">
        {t(`steps.${current}`)}{' '}
        <span className="ms-1 text-sm font-normal text-muted-foreground lg:hidden">
          {t('wizard.position', { step: format.number(position + 1), total: format.number(STEPS.length) })}
        </span>
      </h2>
    </div>
  )
}
