import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { ActionDialog } from '@/components/common/action-dialog'
import { MatterName } from '@/components/common/matter-link'
import { ApiError } from '@/lib/api-client'
import { useApiErrorMessage } from '@/lib/use-form-errors'
import { useStartTimer, useTimer } from '../hooks'
import type { TimerInput } from '../types'

/** Starts a timer. When one is running already, the API says so and the user is asked to stop it first. */
export function useTimerStart(onReplaced?: () => void) {
  const { t } = useTranslation('time')
  const errorMessage = useApiErrorMessage()
  const start = useStartTimer()
  const [waiting, setWaiting] = useState<TimerInput>()
  const running = useTimer(waiting !== undefined)

  /** False when the timer has not started yet. */
  const request = async (input: TimerInput, options: { throwErrors?: boolean } = {}): Promise<boolean> => {
    try {
      await start.mutateAsync(input)
      toast.success(t('timer.started'))
      return true
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setWaiting(input)
        return false
      }
      if (options.throwErrors) throw error
      toast.error(errorMessage(error))
      return false
    }
  }

  return {
    pending: start.isPending,
    start: (input: TimerInput) => void request(input),
    request,
    dialog: waiting && (
      <ActionDialog
        title={t('timer.replaceTitle')}
        description={t('timer.replaceDescription')}
        confirm={t('timer.replace')}
        facts={[
          ...(running.data ? [{ label: t('timer.runningNow'), value: <MatterName matter={running.data.matter} /> }] : []),
          { label: t('timer.newOne'), value: waiting.description },
        ]}
        onConfirm={async () => {
          await start.mutateAsync({ ...waiting, replace: true })
          toast.success(t('timer.started'))
          onReplaced?.()
        }}
        onClose={() => setWaiting(undefined)}
      />
    ),
  }
}
