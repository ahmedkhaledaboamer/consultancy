import { useTranslation } from 'react-i18next'
import type { AdvocateRef } from '@/features/advocates/types'
import { useFormat } from '@/lib/use-format'

/** An expired licence stays in the list with a mark. The API explains it if someone chooses it anyway. */
export function useAdvocateChoices() {
  const { t } = useTranslation('cases')
  const format = useFormat()
  return (advocates: AdvocateRef[]) =>
    advocates.map(({ id, name, licence }) => ({
      value: id,
      label: licence.state === 'expired' ? t('form.expiredOption', { name: format.text(name) }) : format.text(name),
    }))
}
