import type { ClientSource, ClientType, KycDocumentKey, LicenceAuthority, RiskLevel } from '@/features/clients/types'
import type { LocalizedText } from '@/lib/types'
import { addDays } from './clock'
import type { DbActivity, DbClient } from './types'

// Every person, company, phone number, licence and address below is fictional.

const t = (en: string, ar: string): LocalizedText => ({ en, ar })
const NONE = t('', '')

type CompanyRow = ['company', string, string, LicenceAuthority]
type IndividualRow = ['individual', string, string, string]

const clients: (CompanyRow | IndividualRow)[] = [
  ['company', 'Jaziri General Trading LLC', 'الجزيري للتجارة العامة ذ.م.م', 'det'],
  ['company', 'Blue Dhow Logistics FZCO', 'بلو داو للخدمات اللوجستية م.م.ح', 'jafza'],
  ['company', 'Sidra Gate Properties LLC', 'بوابة السدرة للعقارات ذ.م.م', 'det'],
  ['individual', 'Fatima Al Noori', 'فاطمة النوري', 'AE'],
  ['company', 'Palmera Hospitality Group LLC', 'مجموعة بالميرا للضيافة ذ.م.م', 'det'],
  ['company', 'Golden Palm Contracting LLC', 'النخلة الذهبية للمقاولات ذ.م.م', 'det'],
  ['company', 'Vertex Cloud Systems FZ-LLC', 'فيرتكس للأنظمة السحابية م.م.ح', 'dda'],
  ['individual', 'James Hartley', 'جيمس هارتلي', 'GB'],
  ['company', 'Saffron Table Restaurants LLC', 'مطاعم مائدة الزعفران ذ.م.م', 'det'],
  ['company', 'Al Waha Medical Centre LLC', 'مركز الواحة الطبي ذ.م.م', 'det'],
  ['company', 'Gulf Meridian Shipping LLC', 'ميريديان الخليج للشحن ذ.م.م', 'det'],
  ['individual', 'Yousef Al Tamimi', 'يوسف التميمي', 'JO'],
  ['company', 'Lumen Retail Trading LLC', 'لومن لتجارة التجزئة ذ.م.م', 'det'],
  ['company', 'Desert Bloom Cosmetics FZE', 'زهرة الصحراء لمستحضرات التجميل م.م.ح', 'dafza'],
  ['company', 'Harbour Capital Advisory Ltd', 'هاربور كابيتال للاستشارات المحدودة', 'difc'],
  ['individual', 'Priya Raghavan', 'بريا راغافان', 'IN'],
  ['company', 'Falcon Ridge Engineering LLC', 'فالكون ريدج للهندسة ذ.م.م', 'det'],
  ['company', 'Bayt Al Khashab Furniture LLC', 'بيت الخشب للأثاث ذ.م.م', 'det'],
  ['company', 'Orchid Academy FZ-LLC', 'أكاديمية الأوركيد م.م.ح', 'dda'],
  ['individual', 'Hassan Darwish', 'حسن درويش', 'EG'],
  ['company', 'Marina Crest Holdings Ltd', 'مارينا كريست القابضة المحدودة', 'difc'],
  ['company', 'Swiftline Couriers LLC', 'سويفت لاين لخدمات التوصيل ذ.م.م', 'det'],
  ['company', 'Noor Pharma Distribution LLC', 'نور فارما للتوزيع ذ.م.م', 'det'],
  ['individual', 'Elena Petrova', 'إيلينا بتروفا', 'BG'],
  ['company', 'Terra Verde Landscaping LLC', 'تيرا فيردي لتنسيق الحدائق ذ.م.م', 'det'],
]

const FIRST_NAMES = [
  t('Adel', 'عادل'), t('Nadia', 'نادية'), t('Faris', 'فارس'), t('Reem', 'ريم'), t('Samir', 'سمير'), t('Dana', 'دانة'),
  t('Walid', 'وليد'), t('Hala', 'هالة'), t('Karim', 'كريم'), t('Lina', 'لينا'), t('Anand', 'أناند'), t('Sofia', 'صوفيا'),
]
const LAST_NAMES = [
  t('Barakat', 'بركات'), t('Al Harbawi', 'الحرباوي'), t('Sayegh', 'صايغ'), t('Mansouri', 'منصوري'), t('Habib', 'حبيب'),
  t('Naseem', 'نسيم'), t('Al Banna', 'البنا'), t('Karam', 'كرم'), t('Zaidan', 'زيدان'), t('Khoury', 'خوري'),
  t('Ferreira', 'فيريرا'),
]
/** Twelve first and eleven last names, so the first 132 people are all different. */
function fictionalName(n: number): LocalizedText {
  const first = FIRST_NAMES[n % FIRST_NAMES.length]!
  const last = LAST_NAMES[(n * 3) % LAST_NAMES.length]!
  return t(`${first.en} ${last.en}`, `${first.ar} ${last.ar}`)
}

const OWNERSHIP = [['100.00'], ['60.00', '40.00'], ['51.00', '49.00'], ['45.00', '30.00', '25.00']]
const SOURCES: ClientSource[] = ['referral', 'website', 'existing_client', 'event', 'referral']
const AREAS = [
  t('Business Bay', 'الخليج التجاري'), t('Deira', 'ديرة'), t('Al Quoz', 'القوز'), t('Dubai Marina', 'دبي مارينا'),
  t('Jumeirah Lakes Towers', 'أبراج بحيرات الجميرا'), t('Al Barsha', 'البرشاء'),
]

// Client numbers with something to look at. Everyone else is low risk with an approved file.
const HIGH_RISK = [11, 21, 24]
const MEDIUM_RISK = [2, 5, 13, 15, 16, 23]
const PEP = 24
const EXPIRING: Record<number, number> = { 10: 21, 21: 44 }
const PENDING = 16
const REJECTED = 23
const ARCHIVED = 4
/** An old record with the whole address in one line. */
const OLD_ADDRESS = 13
/** Already on the e-invoicing network. */
const ON_NETWORK = [6, 10, 15, 17, 21]

const DOCUMENTS: Record<ClientType, KycDocumentKey[]> = {
  individual: ['id_document', 'proof_of_address', 'source_of_funds'],
  company: ['trade_licence', 'memorandum', 'signatory_id', 'owner_ids', 'proof_of_address', 'vat_certificate'],
}
const EXPIRES: KycDocumentKey[] = ['signatory_id', 'proof_of_address']

const pad = (n: number, size: number) => String(n).padStart(size, '0')

/** `consultants[i]` and `since[i]` come from the client's first matter. */
export function seedClients(now: string, consultants: string[], since: number[]) {
  const activities: Omit<DbActivity, 'id'>[] = []
  let people = 0
  const rows = clients.map(([type, en, ar, origin], i): DbClient => {
    const n = i + 1
    const id = `CL-${1000 + n}`
    const consultant_id = consultants[i]!
    const created_on = addDays(now, -(since[i]! + 12))
    const approvedAt = `${addDays(created_on, 5)}T12:30:00+04:00`
    const identityExpiry = addDays(now, n === ARCHIVED ? -35 : (EXPIRING[n] ?? 130 + ((n * 67) % 700)))
    const domain = en.toLowerCase().split(' ').slice(0, 2).join('-')
    const signatory = n === 1 ? t('Omar Al Jaziri', 'عمر الجزيري') : fictionalName(people++)
    const area = AREAS[n % AREAS.length]!
    const old = n === OLD_ADDRESS
    const taxNumber = `100${pad(200_300_000 + n * 40_123, 9)}003`
    const phone = type === 'company' ? `+971 4 555 0${100 + n}` : `+971 50 555 0${100 + n}`

    activities.push({
      client_id: id, matter_id: null, by: consultant_id, created_at: `${created_on}T09:15:00+04:00`,
      description: t('Client record created', 'أُنشئ سجل العميل'),
    })
    if (n !== PENDING && n !== REJECTED) {
      activities.push({
        client_id: id, matter_id: null, by: 'usr_002', created_at: approvedAt,
        description: t('KYC approved', 'اعتُمد ملف اعرف عميلك'),
      })
    }

    return {
      id,
      type,
      name: t(en, ar),
      consultant_id,
      phone,
      email: type === 'company' ? `office@${domain}.example` : `${domain.replace('-', '.')}@mail.example`,
      address: t(`Office ${100 + n * 7}, ${area.en}${old ? ', Dubai' : ''}`, `مكتب ${100 + n * 7}، ${area.ar}${old ? '، دبي' : ''}`),
      city: old ? NONE : t('Dubai', 'دبي'),
      emirate: old ? null : 'dubai',
      region: NONE,
      country: 'AE',
      participant_id: ON_NETWORK.includes(n) ? taxNumber.slice(0, 10) : null,
      preferred_language: type === 'company' ? (n % 2 ? 'ar' : 'en') : ['AE', 'JO', 'EG'].includes(origin) ? 'ar' : 'en',
      source: SOURCES[n % SOURCES.length]!,
      created_on,
      archived: n === ARCHIVED
        ? { reason: t('Work completed and no longer a client', 'انتهى العمل ولم يعد من عملاء المكتب'), on: addDays(now, -20) }
        : null,
      individual: type === 'individual'
        ? {
            nationality: origin,
            id_type: n % 2 ? 'passport' : 'emirates_id',
            id_number: n % 2 ? `X${4_100_200 + n * 731}` : `784-${1970 + n}-${pad(1_200_000 + n * 3571, 7)}-${n % 10}`,
            id_expires_on: identityExpiry,
            in_business: false,
            trn: null,
          }
        : null,
      company: type === 'company'
        ? {
            licence_number: String(700_000 + n * 1379),
            licence_authority: origin as LicenceAuthority,
            licence_expires_on: identityExpiry,
            trn: taxNumber,
            signatory,
            owners: OWNERSHIP[n % OWNERSHIP.length]!.map((percent, k) => ({
              name: k === 0 ? signatory : fictionalName(people++),
              percent,
            })),
          }
        : null,
      contacts: type === 'company'
        ? [
            {
              id: 'CT-1', name: signatory, position: t('Authorised signatory', 'المفوض بالتوقيع'),
              phone: `+971 50 555 0${200 + n}`, email: `signatory@${domain}.example`, primary: true,
            },
            ...(n % 3 === 0
              ? [{
                  id: 'CT-2', name: fictionalName(people++), position: t('Finance manager', 'المدير المالي'),
                  phone: `+971 50 555 0${300 + n}`, email: `finance@${domain}.example`, primary: false,
                }]
              : []),
          ]
        : [],
      kyc: {
        status: n === PENDING ? 'pending' : n === REJECTED ? 'rejected' : 'approved',
        risk: (HIGH_RISK.includes(n) ? 'high' : MEDIUM_RISK.includes(n) ? 'medium' : 'low') satisfies RiskLevel,
        pep: n === PEP,
        screening: 'clear',
        screened_on: addDays(created_on, 3),
        documents: DOCUMENTS[type].map((key) => ({
          key,
          received_on: n === REJECTED && key === 'owner_ids' ? null : addDays(created_on, 2),
          expires_on: EXPIRES.includes(key) ? addDays(now, 95 + ((n * 41) % 400)) : null,
        })),
        decisions: n === PENDING
          ? []
          : n === REJECTED
            ? [{
                id: 'KD-1', decision: 'rejected', by: 'usr_002', created_at: `${addDays(now, -48)}T10:20:00+04:00`,
                reason: t('Identity documents of the owners were not provided', 'لم تُقدَّم وثائق هوية الملّاك'),
              }]
            : [{
                id: 'KD-1', decision: 'approved', by: 'usr_002', created_at: approvedAt,
                reason: t('Documents complete and screening clear', 'المستندات مكتملة ونتيجة التحري سليمة'),
              }],
      },
    }
  })
  return { rows, activities }
}
