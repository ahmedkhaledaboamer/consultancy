import { zodResolver } from '@hookform/resolvers/zod'
import { FormProvider, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { TextAreaField, TextField } from '@/components/common/fields'
import { FormDialog } from '@/components/common/form-dialog'
import { Notice } from '@/components/common/notice'
import { Button } from '@/components/ui/button'
import { useFieldError } from '@/lib/use-form-errors'
import { useSubmit } from '@/lib/use-submit'
import { useChangeCaseStatus } from '../hooks'
import { closingSchema, filingSchema } from '../schemas'
import type { CaseStatus, CourtCase } from '../types'

function useStatusToast() {
  const { t } = useTranslation('cases')
  return (status: CaseStatus) => toast.success(t('actions.changed', { status: t(`status.${status}`) }))
}

/** Filing needs an advocate with a valid licence. The API checks that and says what is missing. */
export function FilingDialog({ courtCase, onAssign, onClose }: { courtCase: CourtCase; onAssign: () => void; onClose: () => void }) {
  const { t } = useTranslation('cases')
  const change = useChangeCaseStatus(courtCase.id)
  const announce = useStatusToast()
  const form = useForm({
    resolver: zodResolver(filingSchema),
    defaultValues: { number: courtCase.number, year: courtCase.year, filed_on: '', advocate_id: '' },
  })
  const { error, submit, pending } = useSubmit(form, async ({ number, year, filed_on }) => {
    await change.mutateAsync({ status: 'filed', number, year, filed_on })
    announce('filed')
    onClose()
  })
  const blocked = useFieldError()(form.formState.errors.advocate_id)
  return (
    <FormProvider {...form}>
      <FormDialog
        title={t('filing.title')}
        description={t('filing.description')}
        submit={t('filing.submit')}
        dirty={form.formState.isDirty}
        pending={pending}
        error={blocked ? undefined : error}
        onSubmit={submit}
        onClose={onClose}
      >
        {blocked && (
          <div role="alert">
            <Notice
              tone="danger"
              title={t('filing.blocked')}
              action={courtCase.can_change_advocate && (
                <Button type="button" variant="outline" size="sm" onClick={onAssign}>
                  {t(courtCase.advocate ? 'actions.replace' : 'actions.assign')}
                </Button>
              )}
            >
              <p>{blocked}</p>
            </Notice>
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField name="number" label={t('form.number')} script="code" inputMode="numeric" />
          <TextField name="year" label={t('form.year')} script="code" inputMode="numeric" />
        </div>
        <TextField name="filed_on" label={t('filing.filedOn')} type="date" script="code" />
      </FormDialog>
    </FormProvider>
  )
}

export function ClosingDialog({ courtCase, onClose }: { courtCase: CourtCase; onClose: () => void }) {
  const { t } = useTranslation(['cases', 'common'])
  const change = useChangeCaseStatus(courtCase.id)
  const announce = useStatusToast()
  const form = useForm({ resolver: zodResolver(closingSchema), defaultValues: { note: '' } })
  const { error, submit, pending } = useSubmit(form, async ({ note }) => {
    await change.mutateAsync({ status: 'closed', note })
    announce('closed')
    onClose()
  })
  return (
    <FormProvider {...form}>
      <FormDialog
        title={t('closing.title')}
        description={t('closing.description')}
        submit={t('closing.submit')}
        destructive
        dirty={form.formState.isDirty}
        pending={pending}
        error={error}
        onSubmit={submit}
        onClose={onClose}
      >
        <TextAreaField name="note" label={t('common:form.reason')} hint={t('common:form.reasonHint')} />
      </FormDialog>
    </FormProvider>
  )
}
