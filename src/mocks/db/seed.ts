import type { MatterStatus, MatterType } from '@/features/matters/types'
import type { Role } from '@/lib/permissions'
import { addDays, today } from './clock'
import { seedAccounting } from './seed-accounting'
import { seedClients } from './seed-clients'
import { seedHr } from './seed-hr'
import { seedLitigation } from './seed-litigation'
import { seedMatterRecords } from './seed-matters'
import { seedWork, type InvoiceRow } from './seed-work'
import type { Database, DbMatter } from './types'

// Every person, company, case number and amount below is fictional.

const pad = (n: number, size = 3) => String(n).padStart(size, '0')
const t = (en: string, ar: string) => ({ en, ar })

type DetailValues = DbMatter['details']

const users: [Role, string, string, string, string, string, boolean][] = [
  ['admin', 'Huda Al Rayyan', 'هدى الريان', 'Operations Manager', 'مديرة العمليات', 'admin', true],
  ['partner', 'Khalid Al Suhail', 'خالد السهيل', 'Managing Partner', 'الشريك المدير', 'partner', true],
  ['consultant', 'Layla Haddad', 'ليلى حداد', 'Senior Legal Consultant', 'مستشارة قانونية أولى', 'consultant', true],
  ['accountant', 'Ravi Menon', 'رافي مينون', 'Finance Manager', 'مدير الشؤون المالية', 'accountant', true],
  ['hr', 'Mariam Al Zeyoudi', 'مريم الزيودي', 'HR Manager', 'مديرة الموارد البشرية', 'hr', true],
  ['client', 'Omar Al Jaziri', 'عمر الجزيري', 'Client contact', 'ممثل العميل', 'client', true],
  ['consultant', 'Daniel Whitmore', 'دانيال ويتمور', 'Legal Consultant', 'مستشار قانوني', 'd.whitmore', false],
  ['consultant', 'Salma Farouk', 'سلمى فاروق', 'Legal Consultant', 'مستشارة قانونية', 's.farouk', false],
  ['client', 'Nabil Farhat', 'نبيل فرحات', 'Client contact', 'ممثل العميل', 'n.farhat', false],
]

// client number, lead number, type, status, days since opening, title, kind of work
const matters: [number, number, MatterType, MatterStatus, number, string, string, DetailValues][] = [
  [1, 2, 'contract', 'closed', 540, 'Shareholder agreement and share transfer', 'اتفاقية المساهمين ونقل الحصص', { contract_type: 'shareholders', contract_value: '3200000.00' }],
  [3, 3, 'advisory', 'closed', 512, 'Off-plan sale terms review', 'مراجعة شروط البيع على الخارطة', { practice_area: 'real_estate', deliverable: 'opinion' }],
  [2, 7, 'contract', 'closed', 498, 'Warehouse services agreement', 'اتفاقية خدمات المستودعات', { contract_type: 'services', contract_value: '840000.00' }],
  [4, 8, 'advisory', 'closed', 471, 'Will registration', 'تسجيل وصية', { practice_area: 'family_wills', deliverable: 'registration' }],
  [6, 2, 'litigation', 'active', 446, 'Unpaid subcontract works, Tower B', 'أعمال مقاولة باطن غير مدفوعة، البرج ب', { court: 'dubai_first_instance', stage: 'first_instance', claim_amount: '2150000.00' }],
  [5, 3, 'advisory', 'closed', 430, 'Employment handbook update', 'تحديث دليل العاملين', { practice_area: 'employment', deliverable: 'policy' }],
  [7, 7, 'contract', 'closed', 402, 'Software licensing terms', 'شروط ترخيص البرمجيات', { contract_type: 'services', contract_value: '560000.00' }],
  [11, 2, 'litigation', 'active', 388, 'Cargo damage claim', 'مطالبة عن تلف بضائع', { court: 'dubai_appeal', stage: 'appeal', claim_amount: '1480000.00' }],
  [8, 3, 'litigation', 'active', 365, 'End-of-service claim', 'مطالبة بمكافأة نهاية الخدمة', { court: 'dubai_labour', stage: 'first_instance', claim_amount: '312000.00' }],
  [10, 8, 'advisory', 'closed', 350, 'Healthcare facility licence renewal', 'تجديد ترخيص منشأة صحية', { practice_area: 'regulatory', deliverable: 'registration' }],
  [13, 7, 'litigation', 'active', 332, 'Retail lease dispute, Unit G12', 'نزاع إيجار تجاري، الوحدة G12', { court: 'rental_disputes', stage: 'first_instance', claim_amount: '690000.00' }],
  [9, 3, 'contract', 'on_hold', 318, 'Franchise agreement for two branches', 'اتفاقية امتياز لفرعين', { contract_type: 'other', contract_value: '1200000.00' }],
  [12, 2, 'litigation', 'active', 301, 'Bounced cheque recovery', 'تحصيل شيك مرتجع', { court: 'dubai_first_instance', stage: 'execution', claim_amount: '275000.00' }],
  [15, 2, 'company_formation', 'closed', 287, 'DIFC company formation', 'تأسيس شركة في مركز دبي المالي العالمي', { jurisdiction: 'difc', legal_form: 'holding', proposed_name: 'Harbour Capital Partners Ltd' }],
  [14, 8, 'litigation', 'active', 270, 'Trademark opposition', 'اعتراض على علامة تجارية', { court: 'dubai_first_instance', stage: 'first_instance' }],
  [17, 3, 'arbitration', 'active', 255, 'Engineering fees arbitration', 'تحكيم بشأن أتعاب هندسية', { institution: 'diac', seat: 'dubai', claim_amount: '3900000.00' }],
  [16, 7, 'advisory', 'closed', 243, 'Estate planning', 'تخطيط التركة', { practice_area: 'family_wills', deliverable: 'memorandum' }],
  [18, 3, 'litigation', 'active', 229, 'Supplier default claim', 'مطالبة بسبب إخلال مورّد', { court: 'dubai_first_instance', stage: 'first_instance', claim_amount: '455000.00' }],
  [19, 8, 'advisory', 'active', 214, 'Education permit amendments', 'تعديل تصاريح تعليمية', { practice_area: 'regulatory', deliverable: 'registration' }],
  [21, 2, 'advisory', 'active', 201, 'Acquisition due diligence', 'العناية الواجبة لعملية استحواذ', { practice_area: 'corporate', deliverable: 'memorandum' }],
  [20, 7, 'litigation', 'active', 188, 'Delayed handover of apartment', 'تأخر تسليم شقة', { court: 'dubai_first_instance', stage: 'first_instance', claim_amount: '1870000.00' }],
  [22, 3, 'advisory', 'active', 173, 'Driver contract restructuring', 'إعادة هيكلة عقود السائقين', { practice_area: 'employment', deliverable: 'policy' }],
  [23, 8, 'advisory', 'on_hold', 160, 'Product registration advice', 'استشارة بشأن تسجيل المنتجات', { practice_area: 'regulatory', deliverable: 'opinion' }],
  [1, 2, 'contract', 'active', 148, 'Distribution agreement, Northern Emirates', 'اتفاقية توزيع، الإمارات الشمالية', { contract_type: 'distribution', contract_value: '2600000.00' }],
  [24, 3, 'contract', 'active', 137, 'Villa purchase and escrow terms', 'شراء فيلا وشروط حساب الضمان', { contract_type: 'sale', contract_value: '4750000.00' }],
  [6, 7, 'litigation', 'active', 124, 'Retention money claim', 'مطالبة بمبالغ محتجزة', { court: 'dubai_appeal', stage: 'appeal', claim_amount: '980000.00' }],
  [25, 8, 'contract', 'active', 112, 'Municipal maintenance contract', 'عقد صيانة بلدية', { contract_type: 'services', contract_value: '1350000.00' }],
  [5, 3, 'litigation', 'active', 101, 'Hotel fit-out defects', 'عيوب تجهيز فندق', { court: 'dubai_first_instance', stage: 'first_instance', claim_amount: '2240000.00' }],
  [7, 7, 'litigation', 'active', 90, 'Source code ownership', 'ملكية الشيفرة المصدرية', { court: 'difc_courts', stage: 'first_instance' }],
  [2, 2, 'litigation', 'active', 82, 'Freight charges dispute', 'نزاع بشأن أجور الشحن', { court: 'dubai_first_instance', stage: 'first_instance', claim_amount: '365000.00' }],
  [15, 2, 'contract', 'active', 71, 'Fund advisory agreement', 'اتفاقية استشارات صندوق استثماري', { contract_type: 'services', contract_value: '900000.00' }],
  [3, 3, 'advisory', 'active', 63, 'Owners association governance', 'حوكمة جمعية الملاك', { practice_area: 'real_estate', deliverable: 'ongoing' }],
  [10, 8, 'litigation', 'active', 54, 'Physician termination', 'إنهاء خدمة طبيب', { court: 'dubai_labour', stage: 'first_instance', claim_amount: '188000.00' }],
  [13, 7, 'contract', 'active', 46, 'E-commerce terms and privacy notice', 'شروط التجارة الإلكترونية وإشعار الخصوصية', { contract_type: 'other' }],
  [21, 2, 'advisory', 'active', 38, 'Board restructuring', 'إعادة هيكلة مجلس الإدارة', { practice_area: 'corporate', deliverable: 'ongoing' }],
  [9, 3, 'litigation', 'active', 27, 'Kitchen staff wage complaint', 'شكوى أجور موظفي المطبخ', { court: 'dubai_labour', stage: 'first_instance', claim_amount: '96000.00' }],
  [17, 7, 'contract', 'conflict_review', 19, 'Joint venture term sheet', 'وثيقة شروط مشروع مشترك', { contract_type: 'other', contract_value: '5000000.00' }],
  [16, 8, 'advisory', 'conflict_review', 12, 'Guardianship advice', 'استشارة بشأن الوصاية', { practice_area: 'family_wills', deliverable: 'opinion' }],
  [22, 2, 'contract', 'draft', 7, 'Fleet leasing agreement', 'اتفاقية تأجير أسطول', { contract_type: 'lease', contract_value: '720000.00' }],
  [11, 3, 'company_formation', 'draft', 3, 'Free zone subsidiary', 'تأسيس شركة تابعة في منطقة حرة', { jurisdiction: 'jafza', legal_form: 'fzco', proposed_name: 'Meridian Free Zone Logistics FZCO' }],
]

// matter number, days since issue, net AED, paid percentage, days from issue to payment, draft
const invoices: InvoiceRow[] = [
  [5, 348, 42000, 100, 24], [11, 328, 18500, 100, 30], [8, 322, 36000, 100, 41], [12, 309, 24000, 100, 22],
  [13, 296, 15750, 100, 18], [14, 281, 52000, 100, 15], [15, 262, 21400, 100, 33], [16, 247, 47500, 100, 28],
  [17, 236, 12000, 100, 9], [5, 221, 38500, 100, 36], [18, 207, 19800, 100, 26], [19, 193, 27300, 100, 31],
  [20, 178, 64000, 100, 20], [21, 165, 16900, 100, 27], [8, 151, 33250, 100, 45], [22, 139, 22600, 100, 19],
  [24, 124, 29750, 40, 35], [25, 110, 41000, 100, 23], [26, 97, 26400, 0, 0], [16, 88, 39900, 100, 29],
  [27, 76, 17250, 0, 0], [28, 66, 31500, 50, 21], [20, 57, 58000, 100, 25], [30, 48, 23800, 0, 0],
  [31, 41, 45500, 100, 16], [33, 36, 14200, 0, 0], [32, 24, 28700, 0, 0], [5, 16, 35600, 0, 0],
  [35, 9, 49000, 100, 5], [34, 2, 13500, 0, 0, true],
]

/** Matter numbers. */
const CONFIDENTIAL = [17, 20, 28, 33, 35]

/** Two people work on every third matter, never the lead twice. Confidential teams stay small. */
function teamFor(lead: number, n: number): number[] {
  if (n % 3 !== 0 || CONFIDENTIAL.includes(n)) return []
  return [lead === 8 ? 7 : 8]
}

export function createSeed(): Database {
  const now = today()
  const from = (days: number) => addDays(now, -days)
  const userId = (n: number) => `usr_${pad(n)}`
  const matterRows: DbMatter[] = matters.map(([client, lead, type, status, age, en, ar, details], i) => {
    const opened_on = from(age)
    return {
      id: `MAT-${opened_on.slice(0, 4)}-${pad(i + 1)}`,
      client_id: `CL-${1000 + client}`,
      lawyer_id: userId(lead),
      team_ids: teamFor(lead, i + 1).map(userId),
      created_by: userId(lead),
      title: t(en, ar),
      description: t('', ''),
      type,
      details,
      status,
      confidential: CONFIDENTIAL.includes(i + 1),
      opened_on,
      fee: null,
      closed: null,
    }
  })
  const firstMatter = (client: number) => matters.find(([c]) => c === client)!
  const clientNumbers = Array.from({ length: 25 }, (_, i) => i + 1)
  const { rows: clients, activities: clientActivities } = seedClients(
    now,
    clientNumbers.map((n) => userId(firstMatter(n)[1])),
    clientNumbers.map((n) => firstMatter(n)[4]),
  )
  const records = seedMatterRecords(now, clients, matterRows)
  const matter = (n: number) => matterRows[n - 1]!
  const litigation = seedLitigation(records.matters, records.parties)

  return {
    users: users.map(([role, en, ar, titleEn, titleAr, mail, demo], i) => ({
      id: userId(i + 1),
      role,
      name: t(en, ar),
      title: t(titleEn, titleAr),
      email: `${mail}@epixaura.example`,
      demo,
      ...(role === 'client' && { client_id: demo ? 'CL-1001' : 'CL-1006' }),
    })),
    clients,
    matters: records.matters,
    parties: records.parties,
    conflictChecks: records.conflictChecks,
    activities: [...clientActivities, ...records.activities, ...litigation.activities].map((row, i) => ({ ...row, id: `ACT-${pad(i + 1, 4)}` })),
    ...litigation.database,
    ...seedWork(now, records.matters, clients, invoices),
    ...seedAccounting(now),
    ...seedHr(now),
    taxRates: [['standard', 500], ['zero', 0], ['exempt', 0], ['out_of_scope', 0]].map(([category, rate], i) => ({
      id: `TAX-${pad(i + 1)}`, category: String(category), rate: Number(rate), effective_from: '2018-01-01', by: null,
    })),
    templates: [],
    rolePermissions: {},
    settingsLog: [],
    notifications: [
      // Deadline alerts are worked out from the deadlines themselves. See deadline-alerts.ts.
      {
        id: 'ntf_003',
        permission: 'billing.view',
        title: t('Payment received', 'تم استلام دفعة'),
        body: t('Marina Crest Holdings Ltd paid AED 51,450.00', 'سددت مارينا كريست القابضة المحدودة 51,450.00 درهمًا'),
        url: '/billing',
        created_at: `${from(4)}T11:45:00+04:00`,
        read_by: [],
      },
      {
        id: 'ntf_004',
        permission: 'billing.view',
        title: t('Invoice overdue', 'فاتورة متأخرة'),
        body: t('Al Waha Medical Centre LLC, AED 14,910.00', 'مركز الواحة الطبي ذ.م.م، 14,910.00 درهمًا'),
        url: '/billing',
        created_at: `${from(6)}T08:00:00+04:00`,
        read_by: ['usr_004'],
      },
      {
        id: 'ntf_005',
        permission: 'leave.approve',
        title: t('Leave request submitted', 'طلب إجازة جديد'),
        body: t('Salma Farouk asked for 3 days of leave', 'طلبت سلمى فاروق إجازة لمدة 3 أيام'),
        url: '/hr?tab=leave',
        created_at: `${from(1)}T09:20:00+04:00`,
        read_by: [],
      },
      {
        id: 'ntf_006',
        permission: 'conflicts.approve',
        matter_id: matter(37).id,
        title: t('Conflict check needs partner review', 'فحص تعارض مصالح بانتظار مراجعة الشريك'),
        body: t(`Joint venture term sheet, ${matter(37).id}`, `وثيقة شروط مشروع مشترك، ${matter(37).id}`),
        url: `/matters/${matter(37).id}`,
        created_at: `${from(2)}T16:05:00+04:00`,
        read_by: [],
      },
      {
        id: 'ntf_007',
        permission: 'matters.view',
        matter_id: matter(33).id,
        title: t('Medical report received', 'ورد التقرير الطبي'),
        body: t(`Physician termination, ${matter(33).id}`, `إنهاء خدمة طبيب، ${matter(33).id}`),
        url: `/matters/${matter(33).id}`,
        created_at: `${from(3)}T13:40:00+04:00`,
        read_by: ['usr_001', 'usr_002'],
      },
      {
        id: 'ntf_008',
        permission: 'documents.manage',
        matter_id: matter(11).id,
        title: t('Contract ends soon', 'عقد ينتهي قريبًا'),
        body: t(`Lease, Unit G12, ${matter(11).id}`, `عقد إيجار الوحدة G12، ${matter(11).id}`),
        url: '/documents?show=ending',
        created_at: `${from(1)}T07:30:00+04:00`,
        read_by: [],
      },
      {
        id: 'ntf_009',
        permission: 'time.approve',
        title: t('Time waiting for approval', 'سجلات وقت بانتظار الاعتماد'),
        body: t('Consultants submitted their time for the week', 'قدّم المستشارون سجلات وقتهم لهذا الأسبوع'),
        url: '/timesheets?tab=approvals',
        created_at: `${from(1)}T17:30:00+04:00`,
        read_by: [],
      },
      {
        id: 'ntf_010',
        permission: 'client_funds.approve',
        matter_id: matter(25).id,
        title: t('Client money waiting for approval', 'حركة أموال عملاء بانتظار الاعتماد'),
        body: t(`Refund of AED 10,000.00, ${matter(25).id}`, `رد مبلغ 10,000.00 درهم، ${matter(25).id}`),
        url: '/client-funds?tab=approvals',
        created_at: `${from(1)}T10:00:00+04:00`,
        read_by: [],
      },
    ],
  }
}
