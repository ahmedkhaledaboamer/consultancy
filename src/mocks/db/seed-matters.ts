import type { PartyRelation } from '@/features/matters/types'
import type { LocalizedText } from '@/lib/types'
import { findMatches, matterTerms } from '../matching'
import { addDays } from './clock'
import type { DbActivity, DbClient, DbConflictCheck, DbFee, DbMatter, DbParty } from './types'

// Every person, company and amount below is fictional.

const t = (en: string, ar: string): LocalizedText => ({ en, ar })
const pad = (n: number, size = 3) => String(n).padStart(size, '0')

type Kind = 'company' | 'individual'

// matter number, kind, name, relation (none means opponent)
const parties: [number, Kind, string, string, PartyRelation?][] = [
  [1, 'company', 'Sahra Investment Partners LLC', 'صحراء للشراكات الاستثمارية ذ.م.م', 'shareholder'],
  [3, 'company', 'Copper Lantern Storage LLC', 'الفانوس النحاسي للتخزين ذ.م.م', 'counterparty'],
  [5, 'company', 'Ironleaf Main Contracting LLC', 'آيرون ليف للمقاولات الرئيسية ذ.م.م'],
  [5, 'company', 'Tower B Consulting Engineers', 'مهندسو البرج ب الاستشاريون', 'witness'],
  [7, 'company', 'Quill Software Studio FZ-LLC', 'كويل ستوديو للبرمجيات م.م.ح', 'counterparty'],
  [8, 'company', 'Amber Strait Carriers LLC', 'مضيق العنبر للنقل البحري ذ.م.م'],
  [8, 'company', 'Seven Dunes Insurance Brokers', 'الكثبان السبعة لوساطة التأمين', 'insurer'],
  [9, 'company', 'Cobalt Bay Consulting FZ-LLC', 'كوبالت باي للاستشارات م.م.ح'],
  [11, 'company', 'Rimal Plaza Real Estate LLC', 'رمال بلازا للعقارات ذ.م.م'],
  [12, 'company', 'Spice Route Kitchens LLC', 'مطابخ طريق التوابل ذ.م.م', 'counterparty'],
  [13, 'individual', 'Ibrahim Al Anbari', 'إبراهيم العنبري'],
  [15, 'company', 'Desert Blossom Perfumes LLC', 'أزهار الصحراء للعطور ذ.م.م'],
  [16, 'company', 'Skyline Arc Developers LLC', 'سكاي لاين آرك للتطوير العقاري ذ.م.م'],
  [18, 'company', 'Cedar Mill Timber Trading LLC', 'طاحونة الأرز لتجارة الأخشاب ذ.م.م'],
  [20, 'company', 'Pearl Dunes Resorts LLC', 'منتجعات كثبان اللؤلؤ ذ.م.م', 'counterparty'],
  [21, 'company', 'Azure Quay Developments LLC', 'أزور كي للتطوير العقاري ذ.م.م'],
  [24, 'company', 'Northern Oasis Stores LLC', 'متاجر واحة الشمال ذ.م.م', 'counterparty'],
  [25, 'individual', 'Tomas Lindqvist', 'توماس ليندكفيست', 'counterparty'],
  [26, 'company', 'Ironleaf Main Contracting LLC', 'آيرون ليف للمقاولات الرئيسية ذ.م.م'],
  [27, 'company', 'Green Mile Facilities LLC', 'الميل الأخضر لإدارة المرافق ذ.م.م', 'counterparty'],
  [28, 'company', 'Maison Alba Interiors LLC', 'ميزون ألبا للتصميم الداخلي ذ.م.م'],
  [29, 'individual', 'Rashad Al Omrani', 'رشاد العمراني'],
  [30, 'company', 'Blue Harbour Freight LLC', 'الميناء الأزرق للشحن ذ.م.م'],
  [31, 'company', 'Meadow Lane Fund Managers Ltd', 'ميدو لين لإدارة الصناديق المحدودة', 'counterparty'],
  [33, 'individual', 'Nabil Sarraf', 'نبيل صراف'],
  [36, 'individual', 'Arjun Thapa', 'أرجون ثابا'],
  [37, 'company', 'Skyline Arc Developers LLC', 'سكاي لاين آرك للتطوير العقاري ذ.م.م', 'counterparty'],
  [39, 'company', 'Silver Axle Vehicle Rental LLC', 'المحور الفضي لتأجير المركبات ذ.م.م', 'counterparty'],
]

const SUMMARIES: Partial<Record<number, LocalizedText>> = {
  5: t('Recovery of certified but unpaid subcontract works. The court appointed an expert to value the works.', 'مطالبة بقيمة أعمال مقاولة باطن معتمدة وغير مدفوعة. ندبت المحكمة خبيرًا لتقدير قيمة الأعمال.'),
  9: t('Claim for end-of-service gratuity and unused leave after resignation.', 'مطالبة بمكافأة نهاية الخدمة وبدل الإجازات غير المستخدمة بعد الاستقالة.'),
  20: t('Legal due diligence on the target before a share purchase.', 'عناية قانونية واجبة على الشركة المستهدفة قبل شراء الحصص.'),
  37: t('Draft term sheet for a joint engineering venture.', 'مسودة وثيقة شروط لمشروع هندسي مشترك.'),
  38: t('Advice on guardianship options under the applicable personal status law.', 'استشارة بشأن خيارات الوصاية وفق قانون الأحوال الشخصية المطبق.'),
}

function feeFor(n: number): DbFee {
  switch (n % 4) {
    case 0:
      return { type: 'fixed', amount: (18_000 + n * 500) * 100 }
    case 1:
      return { type: 'hourly', hourly_rate: 125_000, cap: n % 8 === 1 ? 6_000_000 : null }
    case 2:
      return { type: 'retainer', monthly_amount: (9_000 + n * 100) * 100, hours_included: 10 }
    default:
      return {
        type: 'milestone',
        milestones: [
          { title: t('Engagement', 'بدء العمل'), amount: 1_500_000 },
          { title: t('First draft or filing', 'المسودة الأولى أو القيد'), amount: 2_000_000 },
          { title: t('Completion', 'الإنجاز'), amount: 1_250_000 },
        ],
      }
  }
}

/** Matter numbers whose check still needs attention. */
const REFERRED = 37
const NOT_CHECKED = [38, 39, 40]
const NO_FEE_YET = 40

export function seedMatterRecords(now: string, clients: DbClient[], source: DbMatter[]) {
  const partyRows: DbParty[] = parties.map(([m, type, en, ar, relation], i) => ({
    id: `PTY-${pad(i + 1)}`,
    matter_id: source[m - 1]!.id,
    role: relation ? 'related_party' : 'opponent',
    relation: relation ?? null,
    type,
    name: t(en, ar),
    // Two matters share one opponent, so the number depends on the name rather than the row.
    identifier: type === 'company'
      ? String(810_000 + parties.findIndex((row) => row[2] === en) * 1733)
      : `784-${1968 + i}-${7_300_000 + i * 2917}-${i % 10}`,
    phone: '',
    email: '',
  }))

  const activities: Omit<DbActivity, 'id'>[] = []
  const checks: Omit<DbConflictCheck, 'id'>[] = []

  const matters = source.map((row, i): DbMatter => {
    const n = i + 1
    const matter: DbMatter = {
      ...row,
      description: SUMMARIES[n] ?? row.description,
      fee: n === NO_FEE_YET ? null : feeFor(n),
    }
    const log = (created_at: string, description: LocalizedText, by = matter.lawyer_id) =>
      activities.push({ client_id: matter.client_id, matter_id: matter.id, description, by, created_at })
    log(`${matter.opened_on}T09:05:00+04:00`, t(`Matter ${matter.id} opened`, `فُتح الملف ${matter.id}`))

    if (!NOT_CHECKED.includes(n)) {
      const created_at = `${matter.opened_on}T10:10:00+04:00`
      const earlier = { clients, parties: partyRows, matters: source.slice(0, n) }
      const { terms, own } = matterTerms(matter, earlier)
      const referred = n === REFERRED
      const reason = referred
        ? t('The counterparty is our client’s opponent in an arbitration', 'الطرف المقابل خصم لعميلنا في تحكيم قائم')
        : t('No adverse interest found', 'لم يظهر أي تعارض في المصالح')
      checks.push({
        matter_id: matter.id,
        terms,
        matches: findMatches(earlier, terms, { matter, own }),
        status: referred ? 'partner_review' : 'clear',
        decisions: [{
          id: 'D-1', decision: referred ? 'partner_review' : 'clear', reason, by: matter.lawyer_id,
          created_at: `${matter.opened_on}T10:25:00+04:00`,
        }],
        created_by: matter.lawyer_id,
        created_at,
      })
      log(
        `${matter.opened_on}T10:25:00+04:00`,
        referred
          ? t('Conflict check sent for partner review', 'أُحيل فحص التعارض إلى الشريك')
          : t('Conflict check cleared', 'أُجيز فحص التعارض'),
      )
      if (!referred) log(`${matter.opened_on}T14:00:00+04:00`, t('Status changed to Active', 'تغيّرت الحالة إلى نشط'))
    }
    if (matter.status === 'on_hold') {
      log(`${addDays(now, -30)}T11:00:00+04:00`, t('Status changed to On hold', 'تغيّرت الحالة إلى معلّق'))
    }
    if (matter.status === 'closed') {
      const at = `${addDays(matter.opened_on, 90)}T15:30:00+04:00`
      matter.closed = { note: t('Work delivered and file reviewed', 'أُنجز العمل وروجع الملف'), by: matter.lawyer_id, at }
      log(at, t('Matter closed', 'أُغلق الملف'))
    }
    return matter
  })

  // Enquiries that were checked before any matter existed.
  const everything = { clients, parties: partyRows, matters }
  const enquiry = (age: number, name: LocalizedText, by: string, status: 'clear' | 'conflict', reason: LocalizedText) => {
    const terms = [{ name, identifier: '' }]
    const date = addDays(now, -age)
    checks.push({
      matter_id: null,
      terms,
      matches: findMatches(everything, terms),
      status,
      decisions: [{ id: 'D-1', decision: status, reason, by, created_at: `${date}T12:00:00+04:00` }],
      created_by: by,
      created_at: `${date}T11:45:00+04:00`,
    })
  }
  enquiry(33, t('Cedar Mill Timber Trading LLC', 'طاحونة الأرز لتجارة الأخشاب ذ.م.م'), 'usr_002', 'conflict',
    t('We act against this company in a pending case', 'نمثّل خصم هذه الشركة في دعوى قائمة'))
  enquiry(6, t('Juniper Events Management', 'جونيبر لإدارة الفعاليات'), 'usr_003', 'clear',
    t('No match in our records', 'لا توجد نتائج مطابقة في سجلاتنا'))

  return {
    matters,
    parties: partyRows,
    activities,
    conflictChecks: checks
      .toSorted((a, b) => a.created_at.localeCompare(b.created_at))
      .map((check, i): DbConflictCheck => ({ ...check, id: `CC-${check.created_at.slice(0, 4)}-${pad(i + 1)}` })),
  }
}
