import { LockIcon, SearchCheckIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { MatterLink } from '@/components/common/matter-link'
import { StateMessage } from '@/components/common/states'
import { Widget } from '@/components/common/widget'
import { useFormat } from '@/lib/use-format'
import type { CheckTerm, ConflictCheck, ConflictMatch } from '../types'
import { CheckStatusBadge, MatchLevelBadge } from './check-status-badge'
import { DecisionForm } from './decision-form'

/** Both spellings when there are two, because a match may be in either. */
export function TermText({ term }: { term: CheckTerm }) {
  const names = [...new Set([term.name.en, term.name.ar].filter(Boolean))]
  return (
    <>
      {names.map((name, index) => (
        <span key={name}>
          {index > 0 && ' / '}
          <bdi>{name}</bdi>
        </span>
      ))}
      {term.identifier && (
        <>
          {names.length > 0 && ' · '}
          <bdi dir="ltr" className="tabular-nums">{term.identifier}</bdi>
        </>
      )}
    </>
  )
}

/** What was searched, what was found, and what was decided. Used by the check page and the matter wizard. */
export function CheckView({ check }: { check: ConflictCheck }) {
  const { t } = useTranslation('conflicts')
  const format = useFormat()
  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="grid gap-4">
        <Widget title={t('terms.title')}>
          <ul className="grid gap-1 px-4 pb-4 text-sm">
            {check.terms.map((term, index) => (
              <li key={index}><TermText term={term} /></li>
            ))}
          </ul>
        </Widget>
        <Widget
          title={t('matches.title')}
          description={t('matches.count', { count: check.matches.length })}
        >
          {check.matches.length === 0 ? (
            <StateMessage icon={SearchCheckIcon} title={t('matches.none')} description={t('matches.noneHint')} />
          ) : (
            <ul className="divide-y border-t">
              {check.matches.map((match) => (
                <MatchRow key={match.id} match={match} term={check.terms[match.term]!} showTerm={check.terms.length > 1} />
              ))}
            </ul>
          )}
        </Widget>
      </div>
      <Widget title={t('decision.title')} action={<CheckStatusBadge status={check.status} />}>
        {check.allowed_decisions.length > 0 ? (
          <DecisionForm key={check.id + check.status} check={check} />
        ) : (
          <p className="px-4 pb-4 text-sm text-muted-foreground">
            {t(check.status === 'partner_review' ? 'decision.waiting' : 'decision.settled')}
          </p>
        )}
        <h3 className="border-t px-4 pt-3 pb-2 text-sm font-medium">{t('decision.history')}</h3>
        {check.decisions.length === 0 ? (
          <p className="px-4 pb-4 text-sm text-muted-foreground">{t('decision.none')}</p>
        ) : (
          <ol className="divide-y border-t text-sm">
            {check.decisions.map((entry) => (
              <li key={entry.id} className="grid gap-1 px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CheckStatusBadge status={entry.decision} />
                  <time dateTime={entry.created_at} className="text-muted-foreground">{format.dateTimeFull(entry.created_at)}</time>
                </div>
                <p><bdi>{format.text(entry.reason)}</bdi></p>
                <p className="text-muted-foreground">{format.text(entry.by.name)}</p>
              </li>
            ))}
          </ol>
        )}
      </Widget>
    </div>
  )
}

function MatchRow({ match, term, showTerm }: { match: ConflictMatch; term: CheckTerm; showTerm: boolean }) {
  const { t } = useTranslation(['conflicts', 'common'])
  const format = useFormat()
  const role = match.relation
    ? t('matches.roleWithRelation', { role: t(`role.${match.role}`), relation: t(`relation.${match.relation as 'other'}`) })
    : t(`role.${match.role}`)
  return (
    <li className="grid gap-x-4 gap-y-1.5 px-4 py-3 text-sm sm:grid-cols-[1fr_auto]">
      <div className="min-w-0">
        <p className="font-medium">
          {match.name ? (
            match.role === 'client' && match.client_id ? (
              <Link to={`/clients/${match.client_id}`} className="underline-offset-4 hover:underline">{format.text(match.name)}</Link>
            ) : (
              <bdi>{format.text(match.name)}</bdi>
            )
          ) : (
            <span className="inline-flex items-center gap-1.5">
              <LockIcon aria-hidden className="size-3.5" />
              {t('matches.hidden')}
            </span>
          )}
        </p>
        <p className="text-muted-foreground">
          {role} · {t(`matches.on.${match.matched_on}`)}
        </p>
        {showTerm && (
          <p className="text-muted-foreground">
            {t('matches.searched')} <TermText term={term} />
          </p>
        )}
        {match.matters.length > 0 && (
          <ul className="mt-1.5 grid gap-1" aria-label={t('matches.matters')}>
            {match.matters.map((matter, index) => (
              <li key={matter.id ?? index} className="flex flex-wrap gap-x-2">
                <MatterLink matter={matter} />
                {matter.id && <bdi dir="ltr" className="text-muted-foreground">{matter.id}</bdi>}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex items-start gap-2 sm:flex-col sm:items-end sm:gap-1">
        <MatchLevelBadge level={match.level} />
        <span className="text-muted-foreground tabular-nums">{t('matches.score', { score: format.number(match.score) })}</span>
      </div>
    </li>
  )
}
