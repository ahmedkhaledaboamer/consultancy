import { zodResolver } from '@hookform/resolvers/zod'
import { FormProvider, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { ChoiceField } from '@/components/common/fields'
import { FormDialog } from '@/components/common/form-dialog'
import { useSubmit } from '@/lib/use-submit'
import { useAddLevel, useCourtOptions } from '../hooks'
import { levelSchema } from '../schemas'
import type { CourtCase } from '../types'
import { CourtFields } from './court-fields'

const NO_COURTS: never[] = []

export function LevelDialog({ courtCase, onClose }: { courtCase: CourtCase; onClose: () => void }) {
  const { t } = useTranslation('cases')
  const add = useAddLevel(courtCase.id)
  const courts = useCourtOptions().data?.courts ?? NO_COURTS
  const form = useForm({
    resolver: zodResolver(levelSchema),
    defaultValues: { level: courtCase.next_levels[0] as string, court_id: '', circuit_id: '' },
  })
  const { error, submit, pending } = useSubmit(form, async (values) => {
    await add.mutateAsync(values)
    toast.success(t('nextLevel.done'))
    onClose()
  })
  return (
    <FormProvider {...form}>
      <FormDialog
        title={t('nextLevel.title')}
        description={t('nextLevel.description')}
        submit={t('nextLevel.submit')}
        dirty={form.formState.isDirty}
        pending={pending}
        error={error}
        onSubmit={submit}
        onClose={onClose}
      >
        <ChoiceField
          name="level"
          label={t('form.level')}
          options={courtCase.next_levels.map((value) => ({ value, label: t(`level.${value}`) }))}
        />
        <CourtFields courts={courts} />
      </FormDialog>
    </FormProvider>
  )
}
