import { CircleAlertIcon, CircleCheckIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { useCan } from '@/features/auth/hooks'
import { useFormat } from '@/lib/use-format'
import { requirementPath } from '../requirements'
import type { Matter } from '../types'

/** What the API asks for before a matter may become active. */
export function RequirementsList({ matter }: { matter: Matter }) {
  const { t } = useTranslation('matters')
  const format = useFormat()
  const can = useCan()
  return (
    <ul className="grid gap-2.5 px-4 pb-4 text-sm">
      {matter.activation.map((requirement) => {
        const link = requirement.met ? undefined : requirementPath(requirement.key, matter, can)
        return (
          <li key={requirement.key} className="flex flex-wrap items-start gap-x-2.5 gap-y-1.5">
            {requirement.met ? (
              <CircleCheckIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
            ) : (
              <CircleAlertIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
            )}
            <span className="flex-1">
              <span className="sr-only">{t(requirement.met ? 'activation.met' : 'activation.missing')} </span>
              {format.text(requirement.message)}
            </span>
            {link && (
              <Button asChild size="sm" variant="outline">
                <Link to={link}>{t(`requirement.${requirement.key}`)}</Link>
              </Button>
            )}
          </li>
        )
      })}
    </ul>
  )
}
