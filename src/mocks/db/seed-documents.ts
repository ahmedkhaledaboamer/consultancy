import type { DocumentCategory, StoredDocumentStatus } from '@/features/documents/types'
import type { LocalizedText } from '@/lib/types'
import { addDays } from './clock'
import type { DbMatter } from './types'
import type { DbDocument, DbFolder } from './types-work'

const t = (en: string, ar: string): LocalizedText => ({ en, ar })
const pad = (n: number, size = 4) => String(n).padStart(size, '0')

const TYPES = {
  pdf: 'application/pdf',
  png: 'image/png',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
}

// matter number, name
const FOLDERS: [number, LocalizedText][] = [
  [5, t('Expert reports', 'تقارير الخبراء')], [5, t('Correspondence', 'المراسلات')], [16, t('Statements', 'المذكرات')],
  [24, t('Signed copies', 'النسخ الموقعة')], [25, t('Title documents', 'مستندات الملكية')],
]

interface Extra {
  folder?: number
  versions?: number
  confidential?: boolean
  shared?: boolean
  archived?: boolean
  /** Days from today to the end, notice days, value in AED. */
  contract?: [ends: number, notice: number | null, aed: number]
}

// matter number, days since upload, category, status, type, title, extras
const DOCUMENTS: [number, number, DocumentCategory, StoredDocumentStatus, keyof typeof TYPES, LocalizedText, Extra?][] = [
  [1, 480, 'contract', 'signed', 'pdf', t('Shareholders’ agreement', 'اتفاقية المساهمين'), { contract: [240, 60, 3_200_000] }],
  [2, 470, 'other', 'approved', 'pdf', t('Off-plan terms opinion', 'رأي بشأن شروط البيع على الخارطة'), { shared: true }],
  [3, 450, 'contract', 'signed', 'pdf', t('Warehouse services agreement', 'اتفاقية خدمات المستودعات'), { contract: [-18, 30, 840_000] }],
  [4, 440, 'other', 'signed', 'pdf', t('Registered will', 'وصية مسجلة'), { confidential: true }],
  [5, 400, 'contract', 'signed', 'pdf', t('Subcontract agreement, Tower B', 'عقد مقاولة الباطن، البرج ب'), {}],
  [5, 90, 'evidence', 'approved', 'pdf', t('Expert report on certified works', 'تقرير الخبير بشأن الأعمال المعتمدة'), { folder: 1, versions: 2 }],
  [5, 30, 'pleading', 'in_review', 'docx', t('Comments on the expert report', 'ملاحظات على تقرير الخبير'), { folder: 1, versions: 3 }],
  [5, 60, 'evidence', 'approved', 'png', t('Site photograph, level 12', 'صورة الموقع، الطابق 12'), {}],
  [7, 380, 'contract', 'signed', 'pdf', t('Software licence terms', 'شروط ترخيص البرمجيات'), { contract: [48, 30, 560_000] }],
  [8, 300, 'evidence', 'approved', 'pdf', t('Bill of lading', 'سند الشحن')],
  [8, 45, 'judgment', 'approved', 'pdf', t('First instance judgment', 'حكم المحكمة الابتدائية'), { shared: true }],
  [9, 120, 'pleading', 'approved', 'pdf', t('Statement of claim', 'صحيفة الدعوى'), { shared: true }],
  [9, 12, 'pleading', 'draft', 'docx', t('Reply memorandum', 'مذكرة الرد'), { versions: 2 }],
  [11, 200, 'contract', 'signed', 'pdf', t('Lease, Unit G12', 'عقد إيجار الوحدة G12'), { contract: [22, 60, 690_000] }],
  [12, 150, 'contract', 'in_review', 'docx', t('Franchise agreement', 'اتفاقية الامتياز'), { contract: [700, 90, 1_200_000], versions: 2 }],
  [14, 280, 'other', 'signed', 'pdf', t('Certificate of incorporation', 'شهادة التأسيس')],
  [15, 100, 'evidence', 'approved', 'png', t('Trademark specimen', 'نموذج العلامة التجارية')],
  [16, 80, 'pleading', 'in_review', 'pdf', t('Statement of claim to the tribunal', 'بيان الدعوى أمام هيئة التحكيم'), { folder: 3, versions: 2 }],
  [16, 210, 'contract', 'signed', 'pdf', t('Engineering services contract', 'عقد الخدمات الهندسية'), { confidential: true }],
  [18, 70, 'correspondence', 'approved', 'pdf', t('Notice of default', 'إخطار بالإخلال')],
  [20, 60, 'other', 'in_review', 'docx', t('Due diligence report', 'تقرير العناية الواجبة'), { confidential: true, versions: 2 }],
  [21, 50, 'evidence', 'approved', 'pdf', t('Sale and purchase agreement', 'اتفاقية البيع والشراء')],
  [22, 40, 'other', 'draft', 'docx', t('Driver contract template', 'نموذج عقد السائقين')],
  [24, 90, 'contract', 'signed', 'pdf', t('Distribution agreement', 'اتفاقية التوزيع'), { folder: 4, contract: [75, 60, 2_600_000], shared: true }],
  [24, 100, 'contract', 'approved', 'docx', t('Distribution agreement, earlier draft', 'اتفاقية التوزيع، مسودة سابقة'), { archived: true }],
  [25, 55, 'contract', 'approved', 'pdf', t('Villa sale contract', 'عقد بيع الفيلا'), { folder: 5, contract: [120, null, 4_750_000] }],
  [25, 54, 'identity', 'approved', 'pdf', t('Purchaser’s identity documents', 'وثائق هوية المشتري'), { folder: 5, confidential: true }],
  [27, 42, 'contract', 'in_review', 'docx', t('Municipal maintenance contract', 'عقد الصيانة البلدية'), { contract: [365, 30, 1_350_000] }],
  [28, 36, 'evidence', 'approved', 'png', t('Fit-out defect photograph', 'صورة عيوب التجهيز'), { confidential: true }],
  [31, 25, 'contract', 'approved', 'pdf', t('Fund advisory agreement', 'اتفاقية استشارات الصندوق'), { contract: [340, 60, 900_000] }],
  [32, 21, 'other', 'draft', 'docx', t('Owners association rules', 'لائحة جمعية الملاك')],
  [33, 18, 'evidence', 'approved', 'pdf', t('Medical report', 'التقرير الطبي'), { confidential: true }],
  [34, 15, 'other', 'in_review', 'docx', t('Privacy notice', 'إشعار الخصوصية'), { versions: 2 }],
  [36, 10, 'evidence', 'draft', 'pdf', t('Wage records', 'سجلات الأجور')],
]

export function seedDocuments(now: string, matters: DbMatter[]): { folders: DbFolder[]; documents: DbDocument[] } {
  const folders = FOLDERS.map(([m, name], i): DbFolder => {
    const { id, client_id } = matters[m - 1]!
    return { id: `FLD-${pad(i + 1, 3)}`, client_id, matter_id: id, name }
  })
  const documents = DOCUMENTS.map(([m, age, category, status, type, title, extra = {}], i): DbDocument => {
    const matter = matters[m - 1]!
    const count = extra.versions ?? 1
    const uploaded = addDays(now, -age)
    const at = (n: number) => `${addDays(uploaded, Math.trunc((age * n) / (count + 1)))}T11:${pad(10 + (i % 45), 2)}:00+04:00`
    const slug = title.en.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    return {
      id: `DOC-${pad(i + 1)}`,
      title,
      client_id: matter.client_id,
      matter_id: matter.id,
      folder_id: extra.folder ? folders[extra.folder - 1]!.id : null,
      category,
      status,
      confidential: extra.confidential ?? false,
      shared: extra.shared ? { by: matter.lawyer_id, at: at(count - 1) } : null,
      archived: extra.archived
        ? { by: matter.lawyer_id, at: `${addDays(now, -80)}T10:00:00+04:00`, reason: t('Replaced by the signed agreement', 'حلّت محلها الاتفاقية الموقعة') }
        : null,
      contract: extra.contract
        ? {
            parties: t('Our client and the counterparty named on the matter', 'موكلنا والطرف المقابل المذكور في الملف'),
            starts_on: addDays(uploaded, 5),
            ends_on: addDays(now, extra.contract[0]),
            renewal_notice_days: extra.contract[1],
            value: extra.contract[2] * 100,
          }
        : null,
      versions: Array.from({ length: count }, (_, n) => ({
        number: n + 1,
        file_name: `${slug}${n > 0 ? `-v${n + 1}` : ''}.${type}`,
        mime: TYPES[type],
        size: 84_000 + ((i * 7919 + n * 3301) % 900) * 1024,
        key: null,
        note: n > 0 ? t('Changes after review', 'تعديلات بعد المراجعة') : t('', ''),
        restored_from: null,
        by: matter.lawyer_id,
        at: at(n),
      })),
      body: null,
      origin: null,
      created_by: matter.lawyer_id,
      created_at: at(0),
    }
  })
  return { folders, documents }
}
