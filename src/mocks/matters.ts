import { needsOpponent, TYPE_FIELDS } from '@/features/matters/fields'
import type {
  FeeAgreement, Matter, MatterConflictState, MatterListItem, MatterStatus,
} from '@/features/matters/types'
import type { LocalizedText } from '@/lib/types'
import { matterTitle, person } from './access'
import { invoiceBalance } from './billing'
import { db } from './db'
import { today } from './db/clock'
import { sum, toMoney } from './db/money'
import type { DbConflictCheck, DbFee, DbMatter, DbUser } from './db/types'
import { can } from './http'
import { kycStatus } from './kyc'
import { matterTerms } from './matching'

export const TRANSITIONS: Record<MatterStatus, MatterStatus[]> = {
  draft: ['conflict_review', 'active', 'closed'],
  conflict_review: ['draft', 'active', 'closed'],
  active: ['on_hold', 'closed'],
  on_hold: ['active', 'closed'],
  closed: [],
}

export const clientOf = (matter: DbMatter) => db.clients.find((c) => c.id === matter.client_id)!

export const allowedStatuses = (user: DbUser, matter: DbMatter): MatterStatus[] =>
  can(user, 'matters.manage') ? TRANSITIONS[matter.status] : []

const latestCheck = (matter: DbMatter): DbConflictCheck | undefined =>
  db.conflictChecks.findLast((check) => check.matter_id === matter.id)

/** A clearance only covers the names that were checked, so changing the parties calls for a new check. */
function conflictOf(matter: DbMatter): { state: MatterConflictState; check_id: string | null } {
  const check = latestCheck(matter)
  if (!check) return { state: 'not_run', check_id: null }
  const current = JSON.stringify(matterTerms(matter, db).terms)
  return { state: JSON.stringify(check.terms) === current ? check.status : 'outdated', check_id: check.id }
}

const CONFLICT_MESSAGES: Record<MatterConflictState, LocalizedText> = {
  clear: { en: 'The conflict check is cleared.', ar: 'أُجيز فحص تعارض المصالح.' },
  not_run: { en: 'No conflict check has been run for this matter.', ar: 'لم يُجرَ فحص تعارض مصالح لهذا الملف.' },
  open: { en: 'The conflict check still needs a decision.', ar: 'لا يزال فحص تعارض المصالح بانتظار قرار.' },
  partner_review: { en: 'The conflict check is waiting for a partner’s decision.', ar: 'فحص تعارض المصالح بانتظار قرار الشريك.' },
  conflict: { en: 'The conflict check found a conflict of interest.', ar: 'أظهر الفحص وجود تعارض في المصالح.' },
  outdated: { en: 'The client or the parties changed after the last conflict check. Run it again.', ar: 'تغيّر العميل أو الأطراف بعد آخر فحص تعارض. أعد الفحص.' },
}

const KYC_MESSAGES: Record<ReturnType<typeof kycStatus>, LocalizedText> = {
  approved: { en: 'The client’s KYC is approved.', ar: 'ملف اعرف عميلك معتمد.' },
  pending: { en: 'The client’s KYC is not approved yet.', ar: 'لم يُعتمد ملف اعرف عميلك بعد.' },
  rejected: { en: 'The client’s KYC was rejected.', ar: 'رُفض ملف اعرف عميلك.' },
  expired: { en: 'A required KYC document of the client has expired.', ar: 'انتهت صلاحية مستند مطلوب في ملف اعرف عميلك.' },
}

function missingSetup(matter: DbMatter): LocalizedText[] {
  const missing: LocalizedText[] = []
  if (!matter.title.en && !matter.title.ar) missing.push({ en: 'title', ar: 'العنوان' })
  const fields = matter.type ? TYPE_FIELDS[matter.type] : null
  if (!fields || fields.some((field) => field.required && !matter.details[field.name])) {
    missing.push({ en: 'type and details', ar: 'النوع والتفاصيل' })
  }
  if (needsOpponent(matter.type) && !db.parties.some((p) => p.matter_id === matter.id && p.role === 'opponent')) {
    missing.push({ en: 'opponent', ar: 'الخصم' })
  }
  if (!matter.fee) missing.push({ en: 'fee agreement', ar: 'اتفاقية الأتعاب' })
  return missing
}

export function activationOf(matter: DbMatter): Matter['activation'] {
  const missing = missingSetup(matter)
  const conflict = conflictOf(matter).state
  const kyc = kycStatus(clientOf(matter))
  return [
    {
      key: 'setup',
      met: missing.length === 0,
      message: missing.length === 0
        ? { en: 'The matter details are complete.', ar: 'بيانات الملف مكتملة.' }
        : {
            en: `The matter still needs: ${missing.map((m) => m.en).join(', ')}.`,
            ar: `لا يزال الملف بحاجة إلى: ${missing.map((m) => m.ar).join('، ')}.`,
          },
    },
    { key: 'conflict_check', met: conflict === 'clear', message: CONFLICT_MESSAGES[conflict] },
    { key: 'client_kyc', met: kyc === 'approved', message: KYC_MESSAGES[kyc] },
  ]
}

export const toMatterListItem = (user: DbUser, matter: DbMatter): MatterListItem => ({
  id: matter.id,
  title: matterTitle(matter),
  type: matter.type,
  status: matter.status,
  client: { id: matter.client_id, name: clientOf(matter).name },
  lead: person(matter.lawyer_id),
  confidential: matter.confidential,
  opened_on: matter.opened_on,
  allowed_statuses: allowedStatuses(user, matter),
})

function toFee(fee: DbFee): FeeAgreement {
  switch (fee.type) {
    case 'hourly':
      return { ...fee, hourly_rate: toMoney(fee.hourly_rate), cap: fee.cap === null ? null : toMoney(fee.cap) }
    case 'fixed':
      return { ...fee, amount: toMoney(fee.amount) }
    case 'milestone':
      return {
        type: 'milestone',
        milestones: fee.milestones.map((m) => ({ title: m.title, amount: toMoney(m.amount) })),
        total: toMoney(sum(fee.milestones.map((m) => m.amount))),
      }
    case 'retainer':
      return { ...fee, monthly_amount: toMoney(fee.monthly_amount) }
  }
}

export function toMatter(user: DbUser, matter: DbMatter): Matter {
  const cases = db.cases.filter((c) => c.matter_id === matter.id).map((c) => c.id)
  return {
    ...toMatterListItem(user, matter),
    title_input: matter.title,
    description: matter.description,
    details: matter.details,
    team: matter.team_ids.map(person),
    created_by: person(matter.created_by),
    fee: matter.fee && toFee(matter.fee),
    parties: db.parties.filter((p) => p.matter_id === matter.id).map(({ id, role, relation, type, name, identifier, phone, email }) => ({
      id, role, relation, type, name, identifier, phone, email,
    })),
    conflict: conflictOf(matter),
    client_kyc: kycStatus(clientOf(matter)),
    activation: activationOf(matter),
    outstanding: {
      deadlines: can(user, 'deadlines.view')
        ? db.deadlines.filter((d) => d.matter_id === matter.id && !d.completed).length
        : null,
      hearings: can(user, 'cases.view')
        ? db.hearings.filter((h) => cases.includes(h.case_id) && !h.outcome && h.starts_at.slice(0, 10) >= today()).length
        : null,
      invoices: can(user, 'billing.view')
        ? db.invoices.filter((i) => i.matter_id === matter.id && invoiceBalance(i) > 0).length
        : null,
    },
    closed: matter.closed && { ...matter.closed, by: person(matter.closed.by) },
  }
}
