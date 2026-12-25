import { useTranslation } from 'react-i18next'
import { useFormat } from '@/lib/use-format'
import type { CaseListItem } from '../types'

export function useCaseChoices() {
  const { t } = useTranslation('cases')
  const format = useFormat()
  return (cases: CaseListItem[]) =>
    cases.map((row) => ({
      value: row.id,
      label: `${row.case_number ? `\u2066${row.case_number}\u2069` : t('noNumber')} · ${row.matter.title ? format.text(row.matter.title) : ''}`,
    }))
}
