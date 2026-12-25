import { SearchCheckIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Spinner } from '@/components/common/spinner'
import { QueryView, StateMessage } from '@/components/common/states'
import { RowsSkeleton } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { CheckView } from '@/features/conflicts/components/check-view'
import { useConflictCheck, useRunCheck } from '@/features/conflicts/hooks'
import { useApiErrorMessage } from '@/lib/use-form-errors'
import { StepFrame } from './step-frame'
import type { StepProps } from './steps'

export function ConflictStep({ matter, onBack, onNext, onExit }: StepProps) {
  const { t } = useTranslation('matters')
  const errorMessage = useApiErrorMessage()
  const run = useRunCheck()
  const [error, setError] = useState<string>()
  const { state, check_id } = matter.conflict
  const outdated = state === 'outdated'
  const settled = state === 'clear' || state === 'conflict' || state === 'partner_review'

  const start = () =>
    run.mutate({ matter_id: matter.id }, { onSuccess: () => setError(undefined), onError: (failure) => setError(errorMessage(failure)) })

  // The decision has a form of its own, so the check sits outside the form of the step.
  return (
    <div className="grid gap-4">
      {check_id && !outdated ? (
        <>
          <SavedCheck id={check_id} />
          {(state === 'clear' || state === 'conflict') && (
            <Button variant="outline" className="justify-self-start" disabled={run.isPending} onClick={start}>
              {run.isPending && <Spinner />}
              {t('wizard.runAgain')}
            </Button>
          )}
        </>
      ) : (
        <StateMessage
          icon={SearchCheckIcon}
          title={t(outdated ? 'wizard.outdatedTitle' : 'wizard.checkTitle')}
          description={t(outdated ? 'wizard.outdatedDescription' : 'wizard.checkDescription')}
          action={
            <Button disabled={run.isPending} onClick={start}>
              {run.isPending && <Spinner />}
              {t('wizard.runCheck')}
            </Button>
          }
          className="rounded-lg border bg-card py-12"
        />
      )}
      <StepFrame
        error={settled ? undefined : error}
        isDraft={matter.status === 'draft'}
        onBack={onBack}
        onSaveDraft={onExit}
        onSubmit={() => (settled ? onNext() : setError(t(state === 'open' ? 'wizard.decisionRequired' : 'wizard.checkRequired')))}
      />
    </div>
  )
}

function SavedCheck({ id }: { id: string }) {
  return (
    <QueryView query={useConflictCheck(id)} skeleton={<RowsSkeleton />}>
      {(check) => <CheckView check={check} />}
    </QueryView>
  )
}
