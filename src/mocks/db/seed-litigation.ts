import type { SpokenLanguage } from '@/features/advocates/types'
import type { CaseLevel, CaseStatus, ClientRole, JudgmentOutcome } from '@/features/cases/types'
import type { AppliedRule } from '@/features/deadlines/types'
import type { LocalizedText } from '@/lib/types'
import { addDays, today, toWorkday } from './clock'
import { option } from './court-lists'
import type {
  DbAgreement, DbCase, DbCaseLevel, DbDeadline, DbDeadlineRule, DbHearing, LitigationDatabase,
} from './litigation-types'
import { parseHundredths } from './money'
import type { DbActivity, DbMatter, DbParty } from './types'

// Every person, law firm, case number and amount below is fictional. The deadline rules are samples: the
// periods and references were made up for the demo and are not the law.

const pad = (n: number, size = 3) => String(n).padStart(size, '0')
const t = (en: string, ar: string): LocalizedText => ({ en, ar })

// name, firm, licence number, authority, days until the licence expires, courts, languages
const advocates: [string, string, string, string, string, 'dubai' | 'federal', number, string[], SpokenLanguage[]][] = [
  ['Saeed Al Mazrui', 'سعيد المزروعي', 'Copper Gate Advocates', 'البوابة النحاسية للمحاماة', 'AL-2041', 'dubai', 412, ['dubai_first_instance', 'dubai_appeal', 'dubai_cassation'], ['ar', 'en']],
  ['Noura Bin Saif', 'نورة بن سيف', 'Quiet Harbour Advocates', 'الميناء الهادئ للمحاماة', 'AL-1876', 'federal', 268, ['dubai_first_instance', 'dubai_appeal', 'dubai_cassation'], ['ar', 'en', 'fr']],
  ['Tariq Bin Haidar', 'طارق بن حيدر', 'Nine Palms Advocates', 'النخلات التسع للمحاماة', 'AL-2310', 'dubai', 24, ['dubai_labour', 'difc_courts', 'diac'], ['ar', 'en']],
  ['Amna Al Rashdi', 'آمنة الراشدي', 'Paper Lantern Advocates', 'الفانوس الورقي للمحاماة', 'AL-1592', 'dubai', 190, ['rental_disputes', 'dubai_first_instance', 'dubai_labour'], ['ar']],
  ['Faris Al Barqawi', 'فارس البرقاوي', 'Long Dune Advocates', 'الكثيب الطويل للمحاماة', 'AL-1127', 'federal', -12, ['dubai_first_instance', 'dubai_appeal'], ['ar', 'en']],
  ['Hind Al Sahlawi', 'هند السهلاوي', 'Stone Bridge Advocates', 'الجسر الحجري للمحاماة', 'AL-2455', 'dubai', 355, ['dubai_first_instance', 'dubai_appeal', 'dubai_labour'], ['ar', 'en', 'ur']],
]

type LevelSeed = [CaseLevel, string, string | null, CaseStatus, filedAfter: number | null, judgment?: [afterOpening: number, JudgmentOutcome, LocalizedText]]

const SUMMARY = {
  partial: t('The court awarded part of the claim and dismissed the rest.', 'قضت المحكمة بجزء من المطالبة ورفضت ما عدا ذلك.'),
  won: t('The court ordered the opponent to pay the full amount of the cheque.', 'ألزمت المحكمة الخصم بسداد كامل قيمة الشيك.'),
  lost: t('The court dismissed the claim for lack of a completion certificate.', 'رفضت المحكمة المطالبة لعدم وجود شهادة إنجاز.'),
}

// matter, advocate, client role, type, opposing counsel, levels from first to current
const cases: [number, number | null, ClientRole, string, string, LevelSeed[]][] = [
  [5, 1, 'claimant', 'commercial', 'Red Oryx Advocates', [['first_instance', 'dubai_first_instance', 'commercial_1', 'ongoing', 30]]],
  [8, 2, 'claimant', 'commercial', 'Tall Mast Advocates', [
    ['first_instance', 'dubai_first_instance', 'commercial_2', 'judged', 14, [240, 'partial', SUMMARY.partial]],
    ['appeal', 'dubai_appeal', 'commercial_1', 'ongoing', 262],
  ]],
  [9, 3, 'claimant', 'labour', '', [['first_instance', 'dubai_labour', 'labour_1', 'reserved', 40]]],
  [11, 4, 'defendant', 'rental', 'White Quay Advocates', [['first_instance', 'rental_disputes', 'rental_1', 'ongoing', 260]]],
  [13, 1, 'claimant', 'commercial', '', [
    ['first_instance', 'dubai_first_instance', 'commercial_1', 'judged', 15, [230, 'won', SUMMARY.won]],
    ['execution', 'dubai_first_instance', 'execution_1', 'ongoing', 287],
  ]],
  [15, 2, 'claimant', 'intellectual_property', '', [['first_instance', 'dubai_first_instance', 'commercial_2', 'filed', 210]]],
  [16, 3, 'claimant', 'arbitration', 'Red Oryx Advocates', [['arbitration', 'diac', null, 'ongoing', 60]]],
  [18, 5, 'claimant', 'commercial', '', [['first_instance', 'dubai_first_instance', 'commercial_2', 'filed', 150]]],
  [21, 4, 'claimant', 'real_estate', 'White Quay Advocates', [['first_instance', 'dubai_first_instance', 'civil_1', 'ongoing', 45]]],
  // Waiting for an advocate, so the appeal cannot be filed yet.
  [26, null, 'claimant', 'commercial', 'Tall Mast Advocates', [
    ['first_instance', 'dubai_first_instance', 'commercial_1', 'judged', 10, [108, 'lost', SUMMARY.lost]],
    ['appeal', 'dubai_appeal', 'commercial_1', 'preparing', null],
  ]],
  [28, 2, 'claimant', 'commercial', '', [['first_instance', 'dubai_first_instance', 'commercial_1', 'ongoing', 25]]],
  [29, 3, 'claimant', 'intellectual_property', '', [['first_instance', 'difc_courts', 'difc_civil', 'ongoing', 30]]],
  [30, 2, 'defendant', 'commercial', 'Tall Mast Advocates', [['first_instance', 'dubai_first_instance', 'commercial_2', 'filed', 50]]],
  [33, 4, 'defendant', 'labour', '', [['first_instance', 'dubai_labour', 'labour_2', 'ongoing', 14]]],
  [36, 3, 'defendant', 'labour', '', [['first_instance', 'dubai_labour', 'labour_1', 'filed', 12]]],
]

// case, days from today, time in Dubai, type, room number or link, the hearing it continues
const hearings: [number, number, string, string, string, number?][] = [
  [1, -40, '09:00', 'pleadings', '4'], [2, -21, '10:30', 'pleadings', '2'], [4, -9, '11:00', 'first', '1'],
  [3, 2, '09:30', 'judgment', '6'], [1, 5, '10:00', 'expert', '4', 1], [7, 8, '14:00', 'case_management', 'https://meet.example/diac-07'],
  [4, 12, '11:30', 'pleadings', '1'], [15, 15, '09:00', 'first', '6'], [2, 19, '10:30', 'judgment', '2'],
  [11, 22, '12:00', 'expert', '3'], [9, 27, '09:30', 'pleadings', '5'], [12, 34, '13:00', 'case_management', 'https://meet.example/difc-12'],
  [5, 41, '10:00', 'pleadings', '8'], [13, 48, '11:00', 'first', '5'], [14, 55, '09:30', 'pleadings', '7'],
]

// Made-up periods and references. See the note at the top of this file.
const rules: [string, string, string, string, number, string?][] = [
  ['File an appeal', 'قيد الاستئناف', 'judgment_issued', 'civil_commercial', 24],
  ['File an appeal', 'قيد الاستئناف', 'judgment_issued', 'labour', 12],
  ['File an appeal', 'قيد الاستئناف', 'judgment_issued', 'rental', 11],
  ['Ask for permission to appeal', 'طلب الإذن بالاستئناف', 'judgment_issued', 'difc', 18],
  ['File a cassation challenge', 'قيد الطعن بالتمييز', 'judgment_issued', 'appeal', 26],
  ['Request a certified copy of the judgment', 'طلب نسخة معتمدة من الحكم', 'judgment_issued', 'any', 5],
  ['Submit comments on the expert report', 'تقديم الملاحظات على تقرير الخبير', 'expert_report', 'any', 9],
  ['File a defence memorandum', 'تقديم مذكرة الدفاع', 'claim_served', 'labour', 8],
  ['File a defence memorandum', 'تقديم مذكرة الدفاع', 'claim_served', 'civil_commercial', 13],
  ['Respond to the execution notice', 'الرد على إعلان التنفيذ', 'execution_notice', 'any', 6],
  ['Submit the statement of claim', 'تقديم بيان الدعوى', 'tribunal_order', 'arbitration', 17],
  ['File an appeal', 'قيد الاستئناف', 'judgment_issued', 'civil_commercial', 21, 'ended'],
]

// case, days from today, verified, completed, rule number or none, title, what started it
const deadlines: [number, number, boolean, boolean, number | null, string, string, LocalizedText][] = [
  [3, 1, true, false, null, 'File reply memorandum', 'تقديم مذكرة الرد', t('Order made at a hearing', 'قرار صادر في جلسة')],
  [1, 3, false, false, 7, 'Submit comments on the expert report', 'تقديم الملاحظات على تقرير الخبير', option('trigger_events', 'expert_report').name],
  [2, 6, true, false, null, 'File appeal documents', 'إيداع مستندات الاستئناف', t('Order made at a hearing', 'قرار صادر في جلسة')],
  [15, 7, false, false, 8, 'Respond to the wage complaint', 'الرد على شكوى الأجور', option('trigger_events', 'claim_served').name],
  [7, 9, true, false, 11, 'Statement of claim to the tribunal', 'تقديم بيان الدعوى إلى هيئة التحكيم', option('trigger_events', 'tribunal_order').name],
  [6, 14, true, false, null, 'Evidence of trademark use', 'تقديم أدلة استعمال العلامة', t('Request from the registry', 'طلب من قلم المحكمة')],
  [4, 18, false, false, null, 'Lease renewal notice', 'إشعار تجديد الإيجار', t('Term of the lease', 'مدة عقد الإيجار')],
  [11, 24, true, false, null, 'Appoint a technical expert', 'تعيين خبير فني', t('Order made at a hearing', 'قرار صادر في جلسة')],
  [12, 32, false, false, null, 'Disclosure of documents', 'الإفصاح عن المستندات', t('Case management order', 'أمر إدارة الدعوى')],
  [5, -12, true, true, null, 'File execution request', 'تقديم طلب التنفيذ', t('Judgment became final', 'صيرورة الحكم نهائيًا')],
  [8, -2, false, false, null, 'Pay the expert’s deposit', 'سداد أمانة الخبير', t('Order from the registry', 'قرار من قلم المحكمة')],
]

// case, basis, AED amount, amounts by stage, payments in AED with days ago
const agreements: [number, DbAgreement['basis'], number, [CaseLevel, number][], [number, number][]][] = [
  [1, 'fixed', 85_000, [], [[30_000, 380], [25_000, 120]]],
  [2, 'per_stage', 0, [['first_instance', 40_000], ['appeal', 35_000]], [[40_000, 140], [15_000, 60]]],
  [3, 'fixed', 18_000, [], [[18_000, 90]]],
  [4, 'per_hearing', 3_500, [], []],
  [5, 'per_stage', 0, [['first_instance', 15_000], ['execution', 9_000]], [[15_000, 70]]],
  [7, 'fixed', 120_000, [], [[60_000, 150]]],
  [8, 'fixed', 22_000, [], [[11_000, 60]]],
  [9, 'fixed', 48_000, [], [[16_000, 100]]],
  [11, 'fixed', 64_000, [], [[20_000, 70]]],
]

/** Works out the court side of the demo data and copies the current number of each case to its matter. */
export function seedLitigation(matters: DbMatter[], parties: DbParty[]) {
  const now = today()
  const matter = (n: number) => matters[n - 1]!
  const openedAt = (n: number, days: number) => toWorkday(addDays(matter(n).opened_on, days))

  const caseRows = cases.map(([m, advocate, client_role, type_id, opposing_counsel, levels], i): DbCase => {
    const year = matter(m).opened_on.slice(0, 4)
    const row: DbCase = {
      id: `CASE-${pad(i + 1)}`,
      matter_id: matter(m).id,
      type_id,
      client_role,
      claim_amount: parseHundredths(matter(m).details.claim_amount),
      opponent_ids: parties.filter((p) => p.matter_id === matter(m).id && p.role === 'opponent').map((p) => p.id),
      opposing_counsel,
      consultant_id: matter(m).lawyer_id,
      advocate_id: advocate === null ? null : `ADV-${pad(advocate)}`,
      levels: levels.map(([level, court_id, circuit_id, status, filedAfter, judged], n): DbCaseLevel => ({
        level,
        number: status === 'preparing' ? '' : String(n === levels.length - 1 ? 1200 + i * 137 : 3100 + i * 71),
        year: status === 'preparing' ? '' : year,
        court_id,
        circuit_id,
        status,
        filed_on: filedAfter === null ? null : openedAt(m, filedAfter),
        judgment: judged
          ? {
              id: `JDG-${pad(i + 1)}`,
              issued_on: openedAt(m, judged[0]),
              outcome: judged[1],
              summary: judged[2],
              amount_awarded: judged[1] === 'partial' ? 86_000_000 : judged[1] === 'won' ? 27_500_000 : null,
              document_id: null,
              recorded_by: matter(m).lawyer_id,
              reviewed: true,
            }
          : null,
      })),
    }
    const current = row.levels.at(-1)!
    if (matter(m).type === 'litigation' && current.number) matter(m).details.case_number = `${current.number}/${current.year}`
    return row
  })
  const courtCase = (n: number) => caseRows[n - 1]!

  const hearingRows = hearings.map(([c, offset, time, type_id, place, previous], i): DbHearing => {
    const row = courtCase(c)
    const online = place.startsWith('https')
    const continued = hearings.some(([, , , , , of]) => of === i + 1)
    return {
      id: `HRG-${pad(i + 1)}`,
      case_id: row.id,
      level: row.levels.at(-1)!.level,
      starts_at: `${toWorkday(addDays(now, offset))}T${time}:00+04:00`,
      duration_minutes: 60,
      type_id,
      court_id: row.levels.at(-1)!.court_id,
      room: online ? '' : place,
      video_link: online ? place : '',
      advocate_id: row.advocate_id,
      attendee_ids: [row.consultant_id],
      notes: offset > 0 && offset < 10 ? t('Agree the main points with the advocate the day before.', 'الاتفاق مع المحامي على النقاط الرئيسية قبل الجلسة بيوم.') : t('', ''),
      required_documents: offset > 0 && offset < 10 ? [{ name: 'Power of attorney', ready: true }, { name: 'Bundle of exhibits', ready: false }] : [],
      outcome: continued
        ? {
            result: 'adjourned',
            decision: t('Adjourned so the parties can study the expert’s report.', 'أُجّلت لاطلاع الأطراف على تقرير الخبير.'),
            recorded_by: row.consultant_id,
            recorded_at: `${toWorkday(addDays(now, offset))}T13:20:00+04:00`,
          }
        : null,
      actions: continued
        ? [{ id: 'ACN-001', title: t('Send the expert’s report to the client', 'إرسال تقرير الخبير إلى العميل'), assignee_id: row.consultant_id, due_on: addDays(now, 1), task_id: null }]
        : [],
      previous_id: previous ? `HRG-${pad(previous)}` : null,
    }
  })

  const year = Number(now.slice(0, 4))
  const ruleRows = rules.map(([en, ar, event_id, court_type_id, days, ended], i): DbDeadlineRule => ({
    id: `RULE-${pad(i + 1)}`,
    title: t(en, ar),
    event_id,
    court_type_id,
    days,
    legal_reference: t(`Sample reference ${i + 1}`, `مرجع تجريبي ${i + 1}`),
    effective_from: ended ? `${year - 5}-01-01` : `${year - 2}-01-01`,
    effective_to: ended ? `${year - 3}-12-31` : null,
  }))

  const deadlineRows = deadlines.map(([c, offset, verified, completed, ruleNumber, en, ar, name], i): DbDeadline => {
    const row = courtCase(c)
    const rule = ruleNumber === null ? null : applyRule(ruleRows[ruleNumber - 1]!)
    const due_on = addDays(now, offset)
    // A date set by the court has no period to count back, so it simply started a few days ago.
    const start_on = rule ? addDays(due_on, 1 - rule.days) : addDays(offset < 0 ? due_on : now, -4 - i)
    const created_at = `${addDays(start_on, -1)}T16:15:00+04:00`
    const by = row.consultant_id
    const at = `${start_on}T10:40:00+04:00`
    const completion = completed ? { by, at: `${addDays(due_on, -1)}T14:10:00+04:00`, note: t('Filed and receipt saved', 'قُدّم الطلب وحُفظ الإيصال'), document_id: null } : null
    return {
      id: `DL-${pad(i + 1)}`,
      matter_id: row.matter_id,
      case_id: row.id,
      title: t(en, ar),
      trigger: { name, date: addDays(start_on, -1) },
      start_on,
      due_on,
      rule,
      responsible_id: by,
      verified: verified ? { by, at } : null,
      completed: completion,
      history: [
        { id: 'H-1', type: 'created', by, at: created_at, reason: null, dates: null },
        ...(verified ? [{ id: 'H-2', type: 'verified' as const, by, at, reason: null, dates: null }] : []),
        ...(completion ? [{ id: 'H-3', type: 'completed' as const, by, at: completion.at, reason: completion.note, dates: null }] : []),
      ],
    }
  })

  const agreementRows = agreements.map(([c, basis, aed, stages, payments], i): DbAgreement => {
    const row = courtCase(c)
    return {
      id: `AFA-${pad(i + 1)}`,
      advocate_id: row.advocate_id!,
      case_id: row.id,
      basis,
      rate: aed * 100,
      stages: stages.map(([level, amount]) => ({ level, amount: amount * 100 })),
      signed_on: addDays(row.levels[0]!.filed_on!, -7),
      document_id: null,
      payments: payments.map(([amount, age], n) => ({
        id: `APY-${pad(i * 3 + n + 1)}`,
        amount: amount * 100,
        paid_on: addDays(now, -age),
        method: 'bank_transfer',
        reference: `TRF-${70_400 + i * 31 + n}`,
        recorded_by: 'usr_004',
      })),
    }
  })

  const activities = caseRows.flatMap((row): Omit<DbActivity, 'id'>[] => {
    const { client_id } = matters.find((m) => m.id === row.matter_id)!
    const entry = (date: string, time: string, description: LocalizedText) => ({
      client_id, matter_id: row.matter_id, case_id: row.id, description, by: row.consultant_id, created_at: `${date}T${time}:00+04:00`,
    })
    return row.levels.flatMap((level) => [
      ...(level.filed_on
        ? [entry(level.filed_on, '12:30', t(`Case ${level.number}/${level.year} filed`, `قُيّدت القضية \u2066${level.number}/${level.year}\u2069`))]
        : []),
      ...(level.judgment ? [entry(level.judgment.issued_on, '15:10', t('Judgment recorded', 'سُجّل الحكم'))] : []),
    ])
  })

  const database: LitigationDatabase = {
    advocates: advocates.map(([en, ar, firmEn, firmAr, licence_number, authority_id, days, court_ids, languages], i) => ({
      id: `ADV-${pad(i + 1)}`,
      name: t(en, ar),
      firm: t(firmEn, firmAr),
      licence_number,
      authority_id,
      licence_expires_on: addDays(now, days),
      court_ids,
      languages,
      phone: `+971 4 555 02${pad(i * 7 + 11, 2)}`,
      email: `advocate${i + 1}@${firmEn.toLowerCase().replaceAll(' ', '-')}.example`,
      address: t(`Office ${300 + i * 17}, Business Bay, Dubai`, `مكتب ${300 + i * 17}، الخليج التجاري، دبي`),
    })),
    agreements: agreementRows,
    cases: caseRows,
    hearings: hearingRows,
    deadlines: deadlineRows,
    deadlineRules: ruleRows,
    alertReads: {},
    advocateFiles: [],
  }
  return { database, activities }
}

/** A copy of the rule to keep with the deadline. */
export const applyRule = (rule: DbDeadlineRule): AppliedRule => ({
  id: rule.id,
  title: rule.title,
  days: rule.days,
  court_type: option('court_types', rule.court_type_id).name,
  legal_reference: rule.legal_reference,
})
