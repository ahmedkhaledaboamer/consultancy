import { LockIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { MatterRef } from '@/lib/types'
import { useFormat } from '@/lib/use-format'

/** Names a matter. When the user may not see it, says only that it is confidential. */
export function MatterName({ matter }: { matter: MatterRef }) {
  const { t } = useTranslation()
  const format = useFormat()
  if (!matter.restricted) return format.text(matter.title)
  return (
    <span className="inline-flex items-center gap-1 text-muted-foreground">
      <LockIcon aria-hidden className="size-3.5 shrink-0" />
      {t('confidential.hidden')}
    </span>
  )
}

export function MatterLink({ matter }: { matter: MatterRef }) {
  if (matter.restricted) return <MatterName matter={matter} />
  return (
    <Link to={`/matters/${matter.id}`} className="text-primary underline-offset-4 hover:underline">
      <MatterName matter={matter} />
    </Link>
  )
}
