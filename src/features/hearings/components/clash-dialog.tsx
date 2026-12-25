import { useTranslation } from 'react-i18next'
import { ConfirmDialog } from '@/components/common/confirm-dialog'
import { useDateText } from '@/lib/use-date-text'
import { useFormat } from '@/lib/use-format'
import type { Clash } from '../types'

/** Says who is busy. About a hearing the user may not see, the API sends nothing more than that. */
export function ClashDialog({ clashes, onConfirm, onCancel }: { clashes: Clash[]; onConfirm: () => void; onCancel: () => void }) {
  const { t } = useTranslation(['hearings', 'cases'])
  const format = useFormat()
  const text = useDateText()
  return (
    <ConfirmDialog
      open
      title={t('clash.title')}
      description={t('clash.description')}
      confirm={t('clash.confirm')}
      cancel={t('clash.back')}
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      <ul className="grid gap-2 rounded-lg border border-warning/40 bg-warning-soft p-3 text-sm text-warning">
        {clashes.map(({ person, role, hearing }, i) => (
          <li key={`${role}-${i}`}>
            {hearing
              ? t('clash.withCase', {
                  name: format.text(person),
                  time: text.time(hearing.starts_at),
                  number: hearing.case_number ? `\u2066${hearing.case_number}\u2069` : t('cases:noNumber'),
                })
              : t('clash.busy', { name: format.text(person) })}
          </li>
        ))}
      </ul>
    </ConfirmDialog>
  )
}
