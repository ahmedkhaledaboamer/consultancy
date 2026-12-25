import type { AdvocateRef, FeeAgreementRow, FeeTotals, Licence } from '@/features/advocates/types'
import type {
  CaseLevel, CaseListItem, CaseRef, CaseStatus, CourtCase, Judgment,
} from '@/features/cases/types'
import type { Deadline, DeadlineListItem, DeadlineSuggestion, Urgency } from '@/features/deadlines/types'
import type { Clash, Hearing, HearingLink, HearingListItem, HearingState } from '@/features/hearings/types'
import type { LocalizedText } from '@/lib/types'
import { canSeeMatter, matterRef, person, worksOn } from './access'
import { record } from './activity'
import { db } from './db'
import { addDays, daysBetween, today, toWorkday } from './db/clock'
import { circuitOf, courtName, findCourt, option } from './db/court-lists'
import type {
  DbAdvocate, DbAgreement, DbCase, DbCaseLevel, DbDeadline, DbDeadlineRule, DbHearing, DbJudgment,
} from './db/litigation-types'
import { sum, toMoney } from './db/money'
import { applyRule } from './db/seed-litigation'
import type { DbUser, Fils } from './db/types'
import { can } from './http'
import { findFile, findTask } from './litigation-links'

// Who may see what. Cases, hearings, deadlines, the calendar, search, alerts and the dashboard all ask here.

export const matterOf = (row: { matter_id: string }) => db.matters.find((m) => m.id === row.matter_id)!
export const caseOf = (row: { case_id: string }) => db.cases.find((c) => c.id === row.case_id)!
const clientOf = (row: DbCase) => db.clients.find((c) => c.id === matterOf(row).client_id)!

/** A consultant sees the cases they are responsible for and those of the matters they work on. */
export function canSeeCase(user: DbUser, row: DbCase): boolean {
  const matter = matterOf(row)
  if (!can(user, 'cases.view') || !canSeeMatter(user, matter)) return false
  return user.role !== 'consultant' || row.consultant_id === user.id || worksOn(user, matter)
}

export const canSeeDeadline = (user: DbUser, row: DbDeadline): boolean =>
  can(user, 'deadlines.view') &&
  canSeeMatter(user, matterOf(row)) &&
  (row.responsible_id === user.id || canSeeCase(user, caseOf(row)))

export const visibleCases = (user: DbUser) => db.cases.filter((row) => canSeeCase(user, row))
export const visibleHearings = (user: DbUser) => db.hearings.filter((row) => canSeeCase(user, caseOf(row)))
export const visibleDeadlines = (user: DbUser) => db.deadlines.filter((row) => canSeeDeadline(user, row))

export const logCase = (user: DbUser, row: DbCase, en: string, ar: string) =>
  record(user, { client_id: matterOf(row).client_id, matter_id: row.matter_id, case_id: row.id }, en, ar)

export function nextId(prefix: string, rows: { id: string }[], size = 3): string {
  const last = Math.max(0, ...rows.map((row) => Number(row.id.slice(prefix.length + 1)) || 0))
  return `${prefix}-${String(last + 1).padStart(size, '0')}`
}

// Advocates

const EXPIRING_WITHIN = 60

export function licenceOf(advocate: DbAdvocate): Licence {
  const days_remaining = daysBetween(today(), advocate.licence_expires_on)
  return {
    state: days_remaining < 0 ? 'expired' : days_remaining <= EXPIRING_WITHIN ? 'expiring' : 'valid',
    expires_on: advocate.licence_expires_on,
    days_remaining,
  }
}

export function advocateRef(id: string | null): AdvocateRef | null {
  const row = db.advocates.find((a) => a.id === id)
  return row ? { id: row.id, name: row.name, firm: row.firm, licence: licenceOf(row) } : null
}

/** Why this advocate cannot take on new work, or null when they can. */
export function licenceProblem(advocate: DbAdvocate): LocalizedText | null {
  if (licenceOf(advocate).state !== 'expired') return null
  const date = new Date(`${advocate.licence_expires_on}T00:00:00Z`)
  const on = date.toLocaleDateString('en-GB', { timeZone: 'UTC' })
  const month = date.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })
  return {
    en: `The licence of ${advocate.name.en} expired on ${date.getUTCDate()} ${month} ${date.getUTCFullYear()}. Renew it on the advocate’s page or choose another advocate.`,
    ar: `انتهى ترخيص ${advocate.name.ar} في \u2066${on}\u2069. جدّد الترخيص من صفحة المحامي أو اختر محاميًا آخر.`,
  }
}

/** Hearings of the case that have started. An hourly or stage fee does not count them. */
const chargedHearings = (agreement: DbAgreement) =>
  db.hearings.filter(
    (h) => h.case_id === agreement.case_id && h.advocate_id === agreement.advocate_id && Date.parse(h.starts_at) <= Date.now(),
  ).length

export function agreedAmount(agreement: DbAgreement): Fils {
  switch (agreement.basis) {
    case 'fixed':
      return agreement.rate
    case 'per_hearing':
      return agreement.rate * chargedHearings(agreement)
    case 'per_stage':
      return sum(agreement.stages.map((stage) => stage.amount))
  }
}

export const paidAmount = (agreement: DbAgreement): Fils => sum(agreement.payments.map((p) => p.amount))

export function feeTotals(agreements: DbAgreement[]): FeeTotals {
  const agreed = sum(agreements.map(agreedAmount))
  const paid = sum(agreements.map(paidAmount))
  return { agreed: toMoney(agreed), paid: toMoney(paid), outstanding: toMoney(agreed - paid) }
}

export function toAgreement(user: DbUser, agreement: DbAgreement): FeeAgreementRow {
  const row = caseOf(agreement)
  const visible = canSeeMatter(user, matterOf(row))
  const advocate = db.advocates.find((a) => a.id === agreement.advocate_id)!
  return {
    id: agreement.id,
    advocate: { id: advocate.id, name: advocate.name },
    matter: matterRef(user, row.matter_id),
    case: visible ? { id: row.id, case_number: caseNumber(currentLevel(row)) } : null,
    basis: agreement.basis,
    rate: agreement.basis === 'per_stage' ? null : toMoney(agreement.rate),
    hearings_charged: agreement.basis === 'per_hearing' ? chargedHearings(agreement) : null,
    stages: agreement.stages.map(({ level, amount }) => ({ level, amount: toMoney(amount) })),
    signed_on: agreement.signed_on,
    totals: feeTotals([agreement]),
    payments: agreement.payments
      .toSorted((a, b) => b.paid_on.localeCompare(a.paid_on) || b.id.localeCompare(a.id))
      .map(({ id, amount, paid_on, method, reference, recorded_by }) => ({
        id, amount: toMoney(amount), paid_on, method, reference, recorded_by: person(recorded_by),
      })),
    document: visible ? findFile(user, agreement.document_id) : null,
  }
}

// Cases

export const currentLevel = (row: DbCase): DbCaseLevel => row.levels.at(-1)!
export const caseNumber = (level: DbCaseLevel): string | null => (level.number ? `${level.number}/${level.year}` : null)

export const caseRef = (row: DbCase): CaseRef => ({
  id: row.id,
  case_number: caseNumber(currentLevel(row)),
  court: courtName(currentLevel(row).court_id).name,
})

/** "Judged" is missing on purpose: only recording a judgment leads there. */
export const TRANSITIONS: Record<CaseStatus, CaseStatus[]> = {
  preparing: ['filed', 'closed'],
  filed: ['ongoing', 'closed'],
  ongoing: ['reserved', 'closed'],
  reserved: ['ongoing', 'closed'],
  judged: ['closed'],
  closed: [],
}

export const NEXT_LEVELS: Record<CaseLevel, CaseLevel[]> = {
  first_instance: ['appeal', 'execution'],
  appeal: ['cassation', 'execution'],
  cassation: ['execution'],
  arbitration: ['execution'],
  execution: [],
}

const isOpenMatter = (row: DbCase) => matterOf(row).status !== 'closed'

export const allowedCaseStatuses = (user: DbUser, row: DbCase): CaseStatus[] =>
  can(user, 'cases.manage') && isOpenMatter(row) ? TRANSITIONS[currentLevel(row).status] : []

export const nextLevels = (user: DbUser, row: DbCase): CaseLevel[] =>
  can(user, 'cases.manage') && isOpenMatter(row) && currentLevel(row).status === 'judged' ? NEXT_LEVELS[currentLevel(row).level] : []

export const canRecordJudgment = (user: DbUser, row: DbCase): boolean =>
  can(user, 'cases.manage') && isOpenMatter(row) &&
  currentLevel(row).level !== 'execution' && ['filed', 'ongoing', 'reserved'].includes(currentLevel(row).status)

/** A closed case, or a case of a closed matter, is read only. */
export const isReadOnly = (row: DbCase) => currentLevel(row).status === 'closed' || !isOpenMatter(row)

export function toCaseListItem(user: DbUser, row: DbCase): CaseListItem {
  const level = currentLevel(row)
  const client = clientOf(row)
  const next = db.hearings
    .filter((h) => h.case_id === row.id && hearingState(h) === 'scheduled')
    .map((h) => h.starts_at)
    .toSorted()[0]
  return {
    id: row.id,
    case_number: caseNumber(level),
    matter: matterRef(user, row.matter_id),
    client: { id: client.id, name: client.name },
    court: courtName(level.court_id),
    level: level.level,
    status: level.status,
    client_role: row.client_role,
    type: option('case_types', row.type_id),
    advocate: advocateRef(row.advocate_id),
    consultant: person(row.consultant_id),
    next_hearing_at: next ?? null,
    confidential: matterOf(row).confidential,
  }
}

export function toCase(user: DbUser, row: DbCase): CourtCase {
  const current = currentLevel(row)
  const editable = can(user, 'cases.manage') && !isReadOnly(row)
  return {
    ...toCaseListItem(user, row),
    number: current.number,
    year: current.year,
    circuit: circuitOf(current.court_id, current.circuit_id),
    claim_amount: row.claim_amount === null ? null : toMoney(row.claim_amount),
    opponents: db.parties.filter((p) => row.opponent_ids.includes(p.id)).map(({ id, name }) => ({ id, name })),
    opposing_counsel: row.opposing_counsel,
    filed_on: current.filed_on,
    levels: row.levels.map((level) => ({
      level: level.level,
      case_number: caseNumber(level),
      court: courtName(level.court_id),
      circuit: circuitOf(level.court_id, level.circuit_id),
      status: level.status,
      filed_on: level.filed_on,
      judgment: level.judgment && { issued_on: level.judgment.issued_on, outcome: level.judgment.outcome },
      current: level === current,
    })),
    allowed_statuses: allowedCaseStatuses(user, row),
    next_levels: nextLevels(user, row),
    can_record_judgment: canRecordJudgment(user, row),
    can_edit: editable,
    can_change_advocate: editable && (row.advocate_id === null || can(user, 'cases.reassign')),
    can_reassign: editable && can(user, 'cases.reassign'),
  }
}

export function toJudgment(user: DbUser, row: DbCase, level: DbCaseLevel, judgment: DbJudgment): Judgment {
  return {
    id: judgment.id,
    case_id: row.id,
    level: level.level,
    case_number: caseNumber(level),
    issued_on: judgment.issued_on,
    summary: judgment.summary,
    outcome: judgment.outcome,
    amount_awarded: judgment.amount_awarded === null ? null : toMoney(judgment.amount_awarded),
    document: findFile(user, judgment.document_id),
    recorded_by: person(judgment.recorded_by),
    suggestions: judgment.reviewed ? [] : suggestDeadlines(level.court_id, 'judgment_issued', judgment.issued_on),
  }
}

/** The matter page shows the number, court and stage of the matter's first case, so both always agree. */
export function syncMatter(row: DbCase): void {
  const matter = matterOf(row)
  if (matter.type !== 'litigation' || db.cases.find((c) => c.matter_id === matter.id) !== row) return
  const { level, court_id } = currentLevel(row)
  const { case_number: _number, claim_amount: _claim, ...details } = matter.details
  const number = caseNumber(currentLevel(row))
  matter.details = {
    ...details,
    court: court_id === 'diac' ? 'other' : court_id,
    stage: level === 'arbitration' ? 'first_instance' : level,
    ...(number && { case_number: number }),
    ...(row.claim_amount !== null && { claim_amount: toMoney(row.claim_amount) }),
  }
}

const FROM_CASE = ['court', 'stage', 'case_number', 'claim_amount'] as const

/** Once a matter has a case, these details can only change on the case itself. */
export function caseDetailErrors(matter: { id: string; details: Record<string, string | undefined> }, details: Record<string, string | undefined>) {
  if (!db.cases.some((row) => row.matter_id === matter.id)) return {}
  const message: LocalizedText = {
    en: 'This comes from the case. Change it on the case page.',
    ar: 'هذه المعلومة مأخوذة من القضية. عدّلها من صفحة القضية.',
  }
  return Object.fromEntries(
    FROM_CASE.filter((field) => (matter.details[field] ?? '') !== (details[field] ?? '')).map((field) => [`details.${field}`, message]),
  )
}

// Hearings

export function hearingState(row: DbHearing): HearingState {
  if (row.outcome) return row.outcome.result === 'adjourned' ? 'adjourned' : 'held'
  return Date.parse(row.starts_at) + row.duration_minutes * 60_000 <= Date.now() ? 'needs_update' : 'scheduled'
}

const endOf = (row: Pick<DbHearing, 'starts_at' | 'duration_minutes'>) => Date.parse(row.starts_at) + row.duration_minutes * 60_000
const toDubai = (time: number) => `${new Date(time + 4 * 3_600_000).toISOString().slice(0, 19)}+04:00`

export function toHearingListItem(user: DbUser, row: DbHearing): HearingListItem {
  const courtCase = caseOf(row)
  return {
    id: row.id,
    starts_at: row.starts_at,
    ends_at: toDubai(endOf(row)),
    state: hearingState(row),
    type: option('hearing_types', row.type_id),
    court: courtName(row.court_id),
    room: row.room,
    video_link: row.video_link,
    case: { ...caseRef(courtCase), case_number: caseNumber(courtCase.levels.find((l) => l.level === row.level)!) },
    matter: matterRef(user, courtCase.matter_id),
    client: clientOf(courtCase).name,
    advocate: advocateRef(row.advocate_id),
    consultant: person(courtCase.consultant_id),
  }
}

const hearingLink = (row: DbHearing | undefined): HearingLink | null =>
  row ? { id: row.id, starts_at: row.starts_at, state: hearingState(row) } : null

export function toHearing(user: DbUser, row: DbHearing): Hearing {
  const courtCase = caseOf(row)
  const open = can(user, 'cases.manage') && !isReadOnly(courtCase) && !row.outcome
  return {
    ...toHearingListItem(user, row),
    level: row.level,
    case_status: currentLevel(courtCase).status,
    duration_minutes: row.duration_minutes,
    attendees: row.attendee_ids.map(person),
    notes: row.notes,
    required_documents: row.required_documents,
    outcome: row.outcome && {
      result: row.outcome.result,
      decision: row.outcome.decision,
      recorded_by: person(row.outcome.recorded_by),
      recorded_at: row.outcome.recorded_at,
    },
    actions: row.actions.map(({ id, title, assignee_id, due_on, task_id }) => ({
      id, title, assignee: person(assignee_id), due_on, task: findTask(user, task_id),
    })),
    previous: hearingLink(db.hearings.find((h) => h.id === row.previous_id)),
    next: hearingLink(db.hearings.find((h) => h.previous_id === row.id)),
    can_edit: open,
    can_record_outcome: open && Date.parse(row.starts_at) <= Date.now(),
  }
}

type Slot = Pick<DbHearing, 'starts_at' | 'duration_minutes' | 'advocate_id' | 'attendee_ids'> & { case_id: string }

/** Other hearings at the same time that need the same people. */
export function findClashes(user: DbUser, slot: Slot, exceptId?: string): Clash[] {
  const people = (row: Slot) => new Set([caseOf(row).consultant_id, ...row.attendee_ids])
  const wanted = people(slot)
  return db.hearings
    .filter((h) => h.id !== exceptId && !h.outcome)
    .filter((h) => Date.parse(h.starts_at) < endOf(slot) && Date.parse(slot.starts_at) < endOf(h))
    .flatMap((h): Clash[] => {
      const hearing = canSeeCase(user, caseOf(h))
        ? { id: h.id, case_number: caseRef(caseOf(h)).case_number, starts_at: h.starts_at, ends_at: toDubai(endOf(h)) }
        : null
      const advocate = slot.advocate_id && h.advocate_id === slot.advocate_id ? advocateRef(h.advocate_id) : null
      return [
        ...(advocate ? [{ person: advocate.name, role: 'advocate' as const, hearing }] : []),
        ...[...people(h)].filter((id) => wanted.has(id)).map((id) => ({ person: person(id).name, role: 'consultant' as const, hearing })),
      ]
    })
}

// Deadlines

export function urgencyOf(days: number): Urgency {
  if (days < 0) return 'overdue'
  if (days <= 1) return 'day_1'
  if (days <= 3) return 'day_3'
  if (days <= 7) return 'day_7'
  return days <= 14 ? 'day_14' : 'later'
}

export const ruleInForce = (rule: DbDeadlineRule, on: string) =>
  rule.effective_from <= on && (rule.effective_to === null || rule.effective_to >= on)

/** The demo counts the days from the day after the event and moves a weekend to Monday. */
export function calculate(rule: DbDeadlineRule, start_on: string): string {
  return toWorkday(addDays(start_on, rule.days - 1))
}

export const applicableRules = (courtId: string, on: string, eventId?: string) =>
  db.deadlineRules.filter(
    (rule) =>
      ruleInForce(rule, on) && (!eventId || rule.event_id === eventId) &&
      ['any', findCourt(courtId)!.type_id].includes(rule.court_type_id),
  )

export const suggestDeadlines = (courtId: string, eventId: string, on: string): DeadlineSuggestion[] =>
  applicableRules(courtId, on, eventId).map((rule) => suggestion(rule, on))

export function suggestion(rule: DbDeadlineRule, on: string): DeadlineSuggestion {
  const start_on = addDays(on, 1)
  return {
    rule: applyRule(rule),
    trigger: { name: option('trigger_events', rule.event_id).name, date: on },
    start_on,
    due_on: calculate(rule, start_on),
  }
}

export function toDeadlineListItem(user: DbUser, row: DbDeadline): DeadlineListItem {
  const days = row.completed ? null : daysBetween(today(), row.due_on)
  return {
    id: row.id,
    title: row.title,
    case: caseRef(caseOf(row)),
    matter: matterRef(user, row.matter_id),
    trigger: row.trigger,
    start_on: row.start_on,
    due_on: row.due_on,
    days_remaining: days,
    urgency: days === null ? null : urgencyOf(days),
    rule: row.rule,
    responsible: person(row.responsible_id),
    status: row.completed ? 'completed' : 'open',
    verification: row.verified ? 'verified' : 'unverified',
    verified: row.verified && { by: person(row.verified.by), at: row.verified.at },
  }
}

export function toDeadline(user: DbUser, row: DbDeadline): Deadline {
  const open = !row.completed && matterOf(row).status !== 'closed'
  return {
    ...toDeadlineListItem(user, row),
    completed: row.completed && {
      by: person(row.completed.by),
      at: row.completed.at,
      note: row.completed.note,
      proof: findFile(user, row.completed.document_id),
    },
    history: row.history.map((event) => ({ ...event, by: person(event.by) })).toReversed(),
    can_verify: open && !row.verified && can(user, 'deadlines.verify'),
    can_change: open && can(user, 'deadlines.manage'),
    can_reassign: open && can(user, 'cases.reassign'),
  }
}
