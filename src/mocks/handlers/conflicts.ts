import { http, HttpResponse } from 'msw'
import {
  DECISIONS, type ConflictCheck, type ConflictCheckListItem, type ConflictMatch, type Decision,
} from '@/features/conflicts/types'
import type { LocalizedText } from '@/lib/types'
import { canSeeMatter, matterRef, person, typed } from '../access'
import { record } from '../activity'
import { db, persist } from '../db'
import { nowIso } from '../db/clock'
import type { DbConflictCheck, DbMatch, DbMatter, DbUser } from '../db/types'
import { can, forbidden, guarded, INVALID, invalid, isOneOf, notFound, paginate, readBody, text, url } from '../http'
import { findMatches, levelOf, matterTerms } from '../matching'
import { normalize } from '../text'
import { reasonError } from './clients'

const matterOf = (id: string) => db.matters.find((m) => m.id === id)!
const isVisible = (user: DbUser, check: DbConflictCheck) => !check.matter_id || canSeeMatter(user, matterOf(check.matter_id))

function toMatch(user: DbUser, match: DbMatch): ConflictMatch {
  const { matter_ids, ...rest } = match
  const matters = matter_ids.map((id) => matterRef(user, id))
  // A client is known to all staff. Other people are known only through the matter they belong to.
  const hidden = match.client_id === null && matters.every((m) => m.restricted)
  return {
    ...rest,
    level: levelOf(match.score),
    matters,
    name: hidden ? null : match.name,
    relation: hidden ? null : match.relation,
  }
}

/** Nobody can judge a match they cannot see, so those checks go to a partner. */
function allowedDecisions(user: DbUser, check: DbConflictCheck): Decision[] {
  if (check.status === 'partner_review') return can(user, 'conflicts.approve') ? ['clear', 'conflict'] : []
  if (check.status !== 'open' || !can(user, 'conflicts.run')) return []
  const sawEverything = check.matches.every((m) => m.matter_ids.every((id) => canSeeMatter(user, matterOf(id))))
  return sawEverything ? [...DECISIONS] : ['partner_review']
}

const toListItem = (user: DbUser, check: DbConflictCheck): ConflictCheckListItem => ({
  id: check.id,
  status: check.status,
  terms: check.terms,
  matter: check.matter_id ? matterRef(user, check.matter_id) : null,
  matches_count: check.matches.length,
  created_by: person(check.created_by),
  created_at: check.created_at,
})

const toCheck = (user: DbUser, check: DbConflictCheck): ConflictCheck => ({
  ...toListItem(user, check),
  matches: check.matches.map((m) => toMatch(user, m)),
  decisions: check.decisions.toReversed().map((d) => ({ ...d, by: person(d.by) })),
  allowed_decisions: allowedDecisions(user, check),
})

const LOG: Record<Decision, LocalizedText> = {
  clear: { en: 'Conflict check cleared', ar: 'أُجيز فحص التعارض' },
  conflict: { en: 'Conflict of interest found', ar: 'تبيّن وجود تعارض في المصالح' },
  partner_review: { en: 'Conflict check sent for partner review', ar: 'أُحيل فحص التعارض إلى الشريك' },
}

const logFor = (user: DbUser, matter: DbMatter | undefined, { en, ar }: LocalizedText) => {
  if (matter) record(user, { client_id: matter.client_id, matter_id: matter.id }, en, ar)
}

export const conflictHandlers = [
  http.get(url('/conflict-checks'), guarded('conflicts.view', ({ request, user }) => {
    const params = new URL(request.url).searchParams
    const search = normalize(params.get('search')?.trim() ?? '')
    const status = params.get('status')
    const matter = params.get('matter')
    const rows = db.conflictChecks.filter(
      (check) =>
        isVisible(user, check) &&
        (!status || check.status === status) &&
        (!matter || check.matter_id === matter) &&
        normalize([check.id, ...check.terms.flatMap((term) => [term.name.en, term.name.ar, term.identifier])].join(' ')).includes(search),
    )
    const page = paginate(request, rows, { created_at: (c) => c.created_at }, '-created_at')
    return HttpResponse.json({ ...page, data: page.data.map((check) => toListItem(user, check)) })
  })),

  http.post(url('/conflict-checks'), guarded('conflicts.run', async ({ request, user }) => {
    const body = await readBody(request)
    let matter: DbMatter | undefined
    let terms = [{ name: typed(body.name), identifier: text(body.identifier) }]
    let own = 0
    if (body.matter_id) {
      matter = db.matters.find((m) => m.id === body.matter_id)
      if (!matter) return notFound(request)
      if (!canSeeMatter(user, matter)) return forbidden(request)
      ;({ terms, own } = matterTerms(matter, db))
    } else if (normalize(text(body.name)).length < 2 && text(body.identifier).length < 4) {
      return invalid(request, {
        name: { en: 'Enter a name, or an ID or licence number.', ar: 'أدخل اسمًا أو رقم هوية أو رخصة.' },
      })
    }
    const check: DbConflictCheck = {
      id: `CC-${nowIso().slice(0, 4)}-${String(db.conflictChecks.length + 1).padStart(3, '0')}`,
      matter_id: matter?.id ?? null,
      terms,
      matches: findMatches(db, terms, matter && { matter, own }),
      status: 'open',
      decisions: [],
      created_by: user.id,
      created_at: nowIso(),
    }
    db.conflictChecks.push(check)
    logFor(user, matter, { en: 'Conflict check run', ar: 'أُجري فحص التعارض' })
    persist()
    return HttpResponse.json({ data: toCheck(user, check) }, { status: 201 })
  })),

  http.get(url('/conflict-checks/:id'), guarded('conflicts.view', ({ request, params, user }) => {
    const check = db.conflictChecks.find((c) => c.id === params.id)
    if (!check) return notFound(request)
    return isVisible(user, check) ? HttpResponse.json({ data: toCheck(user, check) }) : forbidden(request)
  })),

  http.post(url('/conflict-checks/:id/decision'), guarded('conflicts.run', async ({ request, params, user }) => {
    const check = db.conflictChecks.find((c) => c.id === params.id)
    if (!check) return notFound(request)
    if (!isVisible(user, check)) return forbidden(request)
    const { decision, reason } = await readBody(request)
    if (!isOneOf(DECISIONS, decision)) return invalid(request, { decision: INVALID })
    if (!allowedDecisions(user, check).includes(decision)) {
      return invalid(request, {
        decision: {
          en: 'You cannot record this decision. A partner has to review the check, or it is already settled.',
          ar: 'لا يمكنك تسجيل هذا القرار. الفحص بحاجة إلى مراجعة شريك، أو أنه محسوم بالفعل.',
        },
      })
    }
    const errors = reasonError(reason)
    if (errors) return invalid(request, errors)
    check.status = decision
    check.decisions.push({
      id: `D-${check.decisions.length + 1}`, decision, reason: typed(reason), by: user.id, created_at: nowIso(),
    })
    logFor(user, check.matter_id ? matterOf(check.matter_id) : undefined, LOG[decision])
    persist()
    return HttpResponse.json({ data: toCheck(user, check) })
  })),
]
