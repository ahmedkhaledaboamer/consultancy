import { zodResolver } from '@hookform/resolvers/zod'
import { SquareIcon, TimerIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { FormProvider, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { ActionDialog } from '@/components/common/action-dialog'
import { FormDialog } from '@/components/common/form-dialog'
import { MatterLink } from '@/components/common/matter-link'
import { Ref } from '@/components/common/money'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { applyServerErrors } from '@/lib/form-errors'
import { useApiErrorMessage } from '@/lib/use-form-errors'
import { useFormat } from '@/lib/use-format'
import { cn } from '@/lib/utils'
import { useDiscardTimer, useStopTimer, useTimer } from '../hooks'
import { timerSchema } from '../schemas'
import type { Timer } from '../types'
import { useTimerStart } from './use-timer-start'
import { WorkFields } from './work-fields'

const two = (n: number) => String(n).padStart(2, '0')
const clock = (seconds: number) => `${Math.floor(seconds / 3600)}:${two(Math.floor(seconds / 60) % 60)}:${two(seconds % 60)}`

/** The API knows how long the timer runs. In between, the page only counts the seconds since the answer. */
function useElapsed(timer: Timer | null, answeredAt: number) {
  const [now, setNow] = useState(answeredAt)
  const running = timer !== null
  useEffect(() => {
    if (!running) return undefined
    const tick = () => setNow(Date.now())
    tick()
    const interval = setInterval(tick, 1000)
    return () => clearInterval(interval)
  }, [running])
  return timer ? timer.elapsed_seconds + Math.max(0, Math.floor((now - answeredAt) / 1000)) : 0
}

/** The one timer of the user, in the header of every page. It lives on the server, so a refresh changes nothing. */
export function TimerMenu() {
  const { t } = useTranslation('time')
  const query = useTimer(true)
  const timer = query.data ?? null
  const elapsed = useElapsed(timer, query.dataUpdatedAt)
  const [open, setOpen] = useState(false)
  const [dialog, setDialog] = useState<'start' | 'discard'>()
  const discard = useDiscardTimer()
  if (!query.isSuccess) return null
  const time = clock(elapsed)
  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            size={timer ? 'lg' : 'icon-lg'}
            data-testid="timer"
            aria-label={timer ? t('timer.running', { time: time.slice(0, -3) }) : t('timer.open')}
            className={cn(timer && 'gap-1.5 bg-success-soft px-2 max-sm:w-9 max-sm:px-0 text-success hover:bg-success-soft hover:text-success')}
          >
            {/* On a phone there is room for hours and minutes only. */}
            <TimerIcon className={cn(timer && 'max-sm:hidden')} />
            {timer && <span className="text-sm tabular-nums max-sm:hidden"><Ref>{time}</Ref></span>}
            {timer && <span className="text-xs tabular-nums sm:hidden"><Ref>{time.slice(0, -3)}</Ref></span>}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" aria-label={t('timer.title')} className="w-80 max-w-[calc(100vw-1rem)]">
          {timer ? (
            <RunningTimer
              timer={timer}
              time={time}
              onStopped={() => setOpen(false)}
              onDiscard={() => {
                setOpen(false)
                setDialog('discard')
              }}
              onAnother={() => {
                setOpen(false)
                setDialog('start')
              }}
            />
          ) : (
            <div className="grid gap-3">
              <p className="font-medium">{t('timer.open')}</p>
              <Button
                onClick={() => {
                  setOpen(false)
                  setDialog('start')
                }}
              >
                <TimerIcon />{t('timer.start')}
              </Button>
            </div>
          )}
        </PopoverContent>
      </Popover>
      {dialog === 'start' && <TimerForm onClose={() => setDialog(undefined)} />}
      {dialog === 'discard' && (
        <ActionDialog
          title={t('timer.discardTitle')}
          description={t('timer.discardDescription')}
          confirm={t('timer.discard')}
          destructive
          onConfirm={async () => {
            await discard.mutateAsync(undefined)
            toast.success(t('timer.discarded'))
          }}
          onClose={() => setDialog(undefined)}
        />
      )}
    </>
  )
}

function RunningTimer({
  timer, time, onStopped, onDiscard, onAnother,
}: {
  timer: Timer
  time: string
  onStopped: () => void
  onDiscard: () => void
  onAnother: () => void
}) {
  const { t } = useTranslation('time')
  const format = useFormat()
  const errorMessage = useApiErrorMessage()
  const stop = useStopTimer()
  return (
    <div className="grid gap-3 text-sm">
      <div>
        <p className="text-2xl font-semibold tabular-nums"><Ref>{time}</Ref></p>
        <p className="text-muted-foreground">{t('timer.since', { time: format.dateTimeFull(timer.started_at) })}</p>
      </div>
      <div>
        <p className="font-medium"><MatterLink matter={timer.matter} /></p>
        {timer.task && <p>{format.text(timer.task.title)}</p>}
        <p className="text-muted-foreground"><bdi>{format.text(timer.description)}</bdi></p>
        {!timer.billable && <p className="text-muted-foreground">{t('notBillable')}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={stop.isPending}
          onClick={() => stop.mutate(undefined, {
            onSuccess: (entry) => {
              onStopped()
              toast.success(t('timer.stopped', { duration: entry.duration }))
            },
            onError: (error) => toast.error(errorMessage(error)),
          })}
        >
          <SquareIcon />{t('timer.stop')}
        </Button>
        <Button variant="outline" onClick={onDiscard}>{t('timer.discard')}</Button>
        <Button variant="ghost" onClick={onAnother}>{t('timer.another')}</Button>
      </div>
    </div>
  )
}

function TimerForm({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('time')
  const errorMessage = useApiErrorMessage()
  const timer = useTimerStart(onClose)
  const [error, setError] = useState<string>()
  const form = useForm({ resolver: zodResolver(timerSchema), defaultValues: { matter_id: '', task_id: '', description: '', billable: true } })
  const submit = form.handleSubmit(async (values) => {
    setError(undefined)
    try {
      if (await timer.request(values, { throwErrors: true })) onClose()
    } catch (failure) {
      if (!applyServerErrors(form, failure)) setError(errorMessage(failure))
    }
  })
  return (
    <>
      <FormProvider {...form}>
        <FormDialog
          title={t('timer.start')}
          submit={t('timer.start')}
          dirty={form.formState.isDirty}
          pending={form.formState.isSubmitting}
          error={error}
          onSubmit={(event) => void submit(event)}
          onClose={onClose}
        >
          <WorkFields />
        </FormDialog>
      </FormProvider>
      {timer.dialog}
    </>
  )
}
