import { zodResolver } from '@hookform/resolvers/zod'
import { FormProvider, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { SelectField } from '@/components/common/fields'
import { FormDialog } from '@/components/common/form-dialog'
import { useAdvocateOptions } from '@/features/advocates/hooks'
import { useSubmit } from '@/lib/use-submit'
import { useAssignAdvocate } from '../hooks'
import { assignSchema } from '../schemas'
import type { CourtCase } from '../types'
import { useAdvocateChoices } from './use-advocate-options'

export function AssignDialog({ courtCase, onClose }: { courtCase: CourtCase; onClose: () => void }) {
  const { t } = useTranslation('cases')
  const assign = useAssignAdvocate(courtCase.id)
  const advocates = useAdvocateOptions().data
  const choices = useAdvocateChoices()
  const form = useForm({ resolver: zodResolver(assignSchema), defaultValues: { advocate_id: courtCase.advocate?.id ?? '' } })
  const { error, submit, pending } = useSubmit(form, async ({ advocate_id }) => {
    await assign.mutateAsync(advocate_id)
    toast.success(t('assign.done'))
    onClose()
  })
  return (
    <FormProvider {...form}>
      <FormDialog
        title={t('assign.title')}
        description={t('assign.description')}
        submit={t('assign.submit')}
        dirty={form.formState.isDirty}
        pending={pending}
        error={error}
        onSubmit={submit}
        onClose={onClose}
      >
        {/* A select can only show a value it can find, so it starts again when the list arrives. */}
        <SelectField key={String(Boolean(advocates))} name="advocate_id" label={t('list.advocate')} options={choices(advocates ?? [])} />
      </FormDialog>
    </FormProvider>
  )
}
