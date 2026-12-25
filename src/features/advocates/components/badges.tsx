import { BadgeCheckIcon, CircleXIcon, ClockAlertIcon, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { StatusBadge, type Tone } from '@/components/common/status-badge'
import { useFormat } from '@/lib/use-format'
import type { AdvocateRef, Licence, LicenceState } from '../types'

const LICENCE: Record<LicenceState, { tone: Tone; icon: LucideIcon }> = {
  valid: { tone: 'success', icon: BadgeCheckIcon },
  expiring: { tone: 'warning', icon: ClockAlertIcon },
  expired: { tone: 'danger', icon: CircleXIcon },
}

/** `full` also says that it is about a licence, for places without a heading that does. */
export function LicenceBadge({ licence, full = false }: { licence: Licence; full?: boolean }) {
  const { t } = useTranslation('advocates')
  return <StatusBadge {...LICENCE[licence.state]}>{t(`licence.${licence.state}${full ? 'Full' : ''}` as 'licence.valid')}</StatusBadge>
}

/** The advocate's name, with their licence only when something is wrong with it. */
export function AdvocateName({ advocate, link = false }: { advocate: AdvocateRef; link?: boolean }) {
  const format = useFormat()
  const name = format.text(advocate.name)
  return (
    <span>
      {link ? <Link to={`/advocates/${advocate.id}`} className="text-primary underline-offset-4 hover:underline">{name}</Link> : name}
      {' '}
      {advocate.licence.state !== 'valid' && <LicenceBadge licence={advocate.licence} full />}
    </span>
  )
}
