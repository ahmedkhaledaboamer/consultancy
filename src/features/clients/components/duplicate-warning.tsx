import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useFormat } from '@/lib/use-format'
import type { DuplicateClient } from '../types'

/** Opens in a new tab, so checking a possible duplicate does not lose the form. */
export function DuplicateList({ clients }: { clients: DuplicateClient[] }) {
  const { t } = useTranslation('clients')
  const format = useFormat()
  return (
    <ul className="grid gap-1 text-sm">
      {clients.map((client) => (
        <li key={client.id}>
          <Link to={`/clients/${client.id}`} target="_blank" className="font-medium underline underline-offset-4">
            {format.text(client.name)}
          </Link>{' '}
          <bdi dir="ltr">({client.id})</bdi>
          {' · '}
          {t(`duplicates.${client.matched_on}`)}
          {client.status === 'archived' && ` · ${t('status.archived')}`}
        </li>
      ))}
    </ul>
  )
}
