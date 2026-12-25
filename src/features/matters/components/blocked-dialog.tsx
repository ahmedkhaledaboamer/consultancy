import { CircleAlertIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useCan } from '@/features/auth/hooks'
import type { ValidationErrors } from '@/lib/api-client'
import { requirementPath } from '../requirements'
import type { MatterListItem, MatterStatus, RequirementKey } from '../types'

export interface Refusal {
  matter: Pick<MatterListItem, 'id' | 'client'>
  status: MatterStatus
  errors: ValidationErrors
}

/** Says why the API refused a new status, and where each problem can be solved. */
export function BlockedDialog({ refusal, onClose }: { refusal: Refusal; onClose: () => void }) {
  const { t } = useTranslation(['matters', 'common'])
  const can = useCan()
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogTitle className="pe-8 leading-snug">
          {t('blocked.title', { id: `\u2066${refusal.matter.id}\u2069`, status: t(`status.${refusal.status}`) })}
        </DialogTitle>
        <DialogDescription>{t('blocked.description')}</DialogDescription>
        <ul className="grid gap-3">
          {Object.entries(refusal.errors).map(([key, messages]) => {
            const link = requirementPath(key as RequirementKey, refusal.matter, can)
            return (
              <li key={key} className="flex flex-wrap items-start gap-x-3 gap-y-1.5">
                <CircleAlertIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
                <span className="flex-1">{messages[0]}</span>
                {link && (
                  <Button asChild size="sm" variant="outline">
                    <Link to={link}>{t(`requirement.${key as RequirementKey}`)}</Link>
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
        <Button variant="outline" className="justify-self-end" onClick={onClose}>
          {t('common:actions.close')}
        </Button>
      </DialogContent>
    </Dialog>
  )
}
