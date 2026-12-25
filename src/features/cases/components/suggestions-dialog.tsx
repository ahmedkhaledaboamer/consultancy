import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Notice } from '@/components/common/notice'
import { Spinner } from '@/components/common/spinner'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { VerificationBadge } from '@/features/deadlines/components/badges'
import { useDateText } from '@/lib/use-date-text'
import { useApiErrorMessage } from '@/lib/use-form-errors'
import { useFormat } from '@/lib/use-format'
import { useReviewSuggestions } from '../hooks'
import type { Judgment } from '../types'

/** The deadlines the API suggests after a judgment. Nothing is added until someone chooses it. */
export function SuggestionsDialog({ judgment, onClose }: { judgment: Judgment; onClose: () => void }) {
  const { t } = useTranslation(['cases', 'deadlines'])
  const format = useFormat()
  const text = useDateText()
  const errorMessage = useApiErrorMessage()
  const review = useReviewSuggestions(judgment.case_id)
  const [chosen, setChosen] = useState<string[]>([])

  const save = () =>
    review.mutate(
      { judgmentId: judgment.id, ruleIds: chosen },
      {
        onSuccess: () => {
          toast.success(t('suggestions.added', { count: chosen.length }))
          onClose()
        },
      },
    )

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogTitle className="pe-8 leading-snug">{t('suggestions.title')}</DialogTitle>
        <DialogDescription>{t('suggestions.description')}</DialogDescription>
        <Notice tone="warning" title={t('deadlines:demo')} />
        {review.isError && (
          <Alert variant="destructive">
            <AlertDescription>{errorMessage(review.error)}</AlertDescription>
          </Alert>
        )}
        <ul className="grid gap-2">
          {judgment.suggestions.map(({ rule, start_on, due_on }) => (
            <li key={rule.id}>
              <label htmlFor={`rule-${rule.id}`} className="flex items-start gap-3 rounded-lg border border-input p-3 has-checked:border-primary has-checked:bg-accent">
                <Checkbox
                  id={`rule-${rule.id}`}
                  className="mt-0.5"
                  checked={chosen.includes(rule.id)}
                  onChange={(event) =>
                    setChosen((ids) => (event.target.checked ? [...ids, rule.id] : ids.filter((id) => id !== rule.id)))
                  }
                />
                <span className="grid gap-0.5">
                  <span className="font-medium">{format.text(rule.title)}</span>
                  <span className="font-medium">{t('suggestions.due', { date: text.date(due_on) })}</span>
                  <span className="text-muted-foreground">
                    {t('suggestions.period', { count: rule.days, start: text.date(start_on) })} · {format.text(rule.legal_reference)}
                  </span>
                  <span className="mt-1"><VerificationBadge verification="unverified" /></span>
                </span>
              </label>
            </li>
          ))}
        </ul>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={onClose}>{t('suggestions.later')}</Button>
          <Button disabled={review.isPending} onClick={save}>
            {review.isPending && <Spinner />}
            {t('suggestions.add', { count: chosen.length })}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
