import { useState } from 'react'
import type { FieldValues, UseFormReturn } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useUnsavedChanges } from '@/components/common/use-unsaved-changes'
import { applyServerErrors } from '@/lib/form-errors'
import { useApiErrorMessage } from '@/lib/use-form-errors'
import { useUpdateMatter } from '../hooks'
import type { MatterInput } from '../types'
import type { StepProps } from './steps'

/** Saving for the steps that are one form: "next" checks everything, "save draft" may accept gaps. */
export function useStepForm<Values extends FieldValues, Output extends FieldValues>({
  matter,
  form,
  toInput,
  onNext,
  onExit,
  allowGaps = false,
}: Omit<StepProps, 'onBack'> & {
  form: UseFormReturn<Values, unknown, Output>
  toInput: (values: Output) => MatterInput
  allowGaps?: boolean
}) {
  const { t } = useTranslation(['matters', 'common'])
  const errorMessage = useApiErrorMessage()
  const update = useUpdateMatter(matter.id)
  const [error, setError] = useState<string>()
  const { allowLeave, prompt } = useUnsavedChanges(form.formState.isDirty)
  const isDraft = matter.status === 'draft'

  const save = async (input: MatterInput, then: () => void) => {
    setError(undefined)
    try {
      await update.mutateAsync(input)
      allowLeave()
      then()
    } catch (failure) {
      const shown = applyServerErrors(form as unknown as UseFormReturn, failure)
      setError(shown ? t('common:states.fixErrors') : errorMessage(failure))
    }
  }
  const saved = () => {
    toast.success(t(isDraft ? 'wizard.draftSaved' : 'wizard.saved'))
    onExit()
  }
  const invalid = () => setError(t('common:states.fixErrors'))

  return {
    error,
    prompt,
    pending: update.isPending,
    onSubmit: () => void form.handleSubmit((values) => save(toInput(values), onNext), invalid)(),
    onSaveDraft: () => {
      if (allowGaps && isDraft) void save({ ...toInput(form.getValues() as unknown as Output), draft: true }, saved)
      else void form.handleSubmit((values) => save(toInput(values), saved), invalid)()
    },
  }
}
