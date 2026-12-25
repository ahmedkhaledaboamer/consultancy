import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { FormProvider, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { ChoiceField, TextAreaField } from '@/components/common/fields'
import { Spinner } from '@/components/common/spinner'
import { useUnsavedChanges } from '@/components/common/use-unsaved-changes'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { applyServerErrors } from '@/lib/form-errors'
import { useApiErrorMessage } from '@/lib/use-form-errors'
import { message, reason } from '@/lib/validation'
import { useDecideCheck } from '../hooks'
import { DECISIONS, type ConflictCheck, type Decision } from '../types'

const schema = z.object({ decision: z.enum(DECISIONS, message('required')), reason })

export function DecisionForm({ check }: { check: ConflictCheck }) {
  const { t } = useTranslation(['conflicts', 'common'])
  const errorMessage = useApiErrorMessage()
  const decide = useDecideCheck(check.id)
  const [error, setError] = useState<string>()
  const onlyReferral = check.allowed_decisions.length === 1 && check.allowed_decisions[0] === 'partner_review'
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: { decision: onlyReferral ? 'partner_review' : undefined, reason: '' } as { decision: Decision; reason: string },
  })
  const { prompt } = useUnsavedChanges(form.formState.isDirty)
  const submit = form.handleSubmit(async (values) => {
    setError(undefined)
    try {
      await decide.mutateAsync(values)
      toast.success(t('decision.saved'))
    } catch (failure) {
      if (!applyServerErrors(form, failure)) setError(errorMessage(failure))
    }
  })
  return (
    <FormProvider {...form}>
      <form noValidate className="grid gap-4 px-4 pb-4" onSubmit={(event) => void submit(event)}>
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {onlyReferral && <p className="text-sm text-muted-foreground">{t('decision.onlyReferral')}</p>}
        <ChoiceField
          name="decision"
          label={t('decision.label')}
          options={check.allowed_decisions.map((value) => ({ value, label: t(`decision.options.${value}`) }))}
        />
        <TextAreaField name="reason" label={t('common:form.reason')} hint={t('common:form.reasonHint')} />
        <Button type="submit" className="justify-self-start" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting && <Spinner />}
          {t('decision.save')}
        </Button>
      </form>
      {prompt}
    </FormProvider>
  )
}
