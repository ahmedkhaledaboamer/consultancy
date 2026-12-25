import { useFormContext, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { SelectField } from '@/components/common/fields'
import { useFieldChange } from '@/lib/use-field-change'
import { useFormat } from '@/lib/use-format'
import type { Court } from '../types'

/** Courts that hear the chosen level, then the circuits of the chosen court. */
export function CourtFields({ courts }: { courts: Court[] }) {
  const { t } = useTranslation('cases')
  const format = useFormat()
  const form = useFormContext<{ level: string; court_id: string; circuit_id: string }>()
  const { control, setValue } = form
  const [level, courtId] = useWatch({ control, name: ['level', 'court_id'] })

  // A choice that no longer fits goes away with the one it depended on.
  useFieldChange(form, (field, values) => {
    if (field === 'level' && !courts.some((c) => c.id === values.court_id && c.levels.some((l) => l === values.level))) setValue('court_id', '')
    if (field === 'court_id' && values.circuit_id) setValue('circuit_id', '')
  })

  const options = (rows: Pick<Court, 'id' | 'name'>[]) => rows.map(({ id, name }) => ({ value: id, label: format.text(name) }))
  const circuits = courts.find((court) => court.id === courtId)?.circuits ?? []
  return (
    <>
      <SelectField name="court_id" label={t('list.court')} options={options(courts.filter((c) => c.levels.some((l) => l === level)))} />
      <SelectField name="circuit_id" label={t('overview.circuit')} optional disabled={circuits.length === 0} options={options(circuits)} />
    </>
  )
}
