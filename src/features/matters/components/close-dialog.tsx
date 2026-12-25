import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { FormProvider, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'
import { ConfirmDialog } from '@/components/common/confirm-dialog'
import { CheckboxField, TextAreaField } from '@/components/common/fields'
import { FormDialog } from '@/components/common/form-dialog'
import { applyServerErrors } from '@/lib/form-errors'
import { useApiErrorMessage } from '@/lib/use-form-errors'
import { useFormat } from '@/lib/use-format'
import { reason } from '@/lib/validation'
import { useMatter } from '../hooks'
import { CLOSING_ITEMS, type ClosingItem, type StatusInput } from '../types'

const schema = z.object({ checklist: z.array(z.enum(CLOSING_ITEMS)), note: reason })
type Values = z.infer<typeof schema>

/** Every item on the checklist, then one last question, because closing cannot be undone. */
export function CloseDialog({
  matterId,
  onSubmit,
  onClose,
}: {
  matterId: string
  onSubmit: (input: StatusInput) => Promise<unknown>
  onClose: () => void
}) {
  const { t } = useTranslation(['matters', 'common'])
  const format = useFormat()
  const errorMessage = useApiErrorMessage()
  const outstanding = useMatter(matterId).data?.outstanding
  const [error, setError] = useState<string>()
  const [confirming, setConfirming] = useState<Values>()
  const [pending, setPending] = useState(false)
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { checklist: [] as ClosingItem[], note: '' } })

  const review = form.handleSubmit((values) => {
    const complete = values.checklist.length === CLOSING_ITEMS.length
    setError(complete ? undefined : t('close.incomplete'))
    if (complete) setConfirming(values)
  })

  const close = async (values: Values) => {
    setPending(true)
    try {
      await onSubmit({ status: 'closed', ...values })
      onClose()
    } catch (failure) {
      setConfirming(undefined)
      setPending(false)
      if (!applyServerErrors(form, failure)) setError(errorMessage(failure))
    }
  }

  // Facts from the API, so nobody ticks a box without knowing what is still open.
  const open = [
    outstanding?.deadlines && t('close.openDeadlines', { count: outstanding.deadlines }),
    outstanding?.hearings && t('close.openHearings', { count: outstanding.hearings }),
    outstanding?.invoices && t('close.openInvoices', { count: outstanding.invoices }),
  ].filter(Boolean) as string[]

  return (
    <FormProvider {...form}>
      <FormDialog
        title={t('close.title', { id: `\u2066${matterId}\u2069` })}
        description={t('close.description')}
        submit={t('close.continue')}
        dirty={form.formState.isDirty}
        pending={pending}
        error={error}
        onSubmit={(event) => void review(event)}
        onClose={onClose}
      >
        {open.length > 0 && (
          <div role="note" className="rounded-lg border border-warning/40 bg-warning-soft p-3 text-sm text-warning">
            <p className="font-medium">{t('close.stillOpen')}</p>
            <p>{open.join(format.isRtl ? '، ' : ', ')}</p>
          </div>
        )}
        <fieldset className="grid gap-3">
          <legend className="mb-3 text-sm font-medium">{t('close.checklist')}</legend>
          {CLOSING_ITEMS.map((item) => (
            <CheckboxField key={item} name="checklist" value={item} label={t(`close.items.${item}`)} />
          ))}
        </fieldset>
        <TextAreaField name="note" label={t('close.note')} hint={t('common:form.reasonHint')} />
      </FormDialog>
      <ConfirmDialog
        open={confirming !== undefined}
        title={t('close.confirmTitle')}
        description={t('close.confirmDescription')}
        confirm={t('close.confirm')}
        destructive
        pending={pending}
        onCancel={() => setConfirming(undefined)}
        onConfirm={() => confirming && void close(confirming)}
      />
    </FormProvider>
  )
}
