import type { TemplatePreview, TemplateSummary } from '@/features/documents/types'
import type { LocalizedText } from '@/lib/types'
import { matterTitle, person } from './access'
import { db } from './db'
import type { DbClient, DbMatter } from './db/types'
import { fullAddress } from './parties'

interface Template extends TemplateSummary {
  title: string
  paragraphs: string[]
}

const t = (en: string, ar: string): LocalizedText => ({ en, ar })

// Sample wording for the demo. It has not been reviewed for real use.
export const TEMPLATES: Template[] = [
  {
    id: 'engagement-en', category: 'correspondence', language: 'en',
    name: t('Engagement letter, English', 'خطاب تكليف بالإنجليزية'),
    description: t('Confirms the scope of work and the fee arrangement.', 'يؤكد نطاق العمل وترتيب الأتعاب.'),
    title: 'Engagement letter, {{client_name}}',
    paragraphs: [
      '{{date}}', '{{client_name}}', '{{client_address}}', 'Subject: {{matter_title}} ({{matter_id}})',
      'Thank you for instructing {{firm_name}}. This letter confirms the terms on which we will act for you in this matter.',
      'The responsible consultant is {{lead_name}}. Our work covers the matter named above. Any further work needs a separate written instruction.',
      'Our fees are charged as set out in the fee agreement for this matter. Fees are stated before value added tax.',
      'Please sign and return a copy of this letter to confirm that you accept these terms.',
      'For {{firm_name}}', 'Accepted by {{client_name}}: ______________________',
    ],
  },
  {
    id: 'engagement-ar', category: 'correspondence', language: 'ar',
    name: t('Engagement letter, Arabic', 'خطاب تكليف بالعربية'),
    description: t('The Arabic version of the engagement letter.', 'النسخة العربية من خطاب التكليف.'),
    title: 'خطاب تكليف، {{client_name}}',
    paragraphs: [
      '{{date}}', 'السادة / {{client_name}}', '{{client_address}}', 'الموضوع: {{matter_title}} ({{matter_id}})',
      'نشكركم على تكليف {{firm_name}}. يؤكد هذا الخطاب الشروط التي نتولى بموجبها هذا العمل نيابةً عنكم.',
      'المستشار المسؤول هو {{lead_name}}. يقتصر عملنا على الموضوع المذكور أعلاه، ويحتاج أي عمل إضافي إلى تكليف كتابي مستقل.',
      'تُحتسب أتعابنا وفق اتفاقية الأتعاب الخاصة بهذا الملف، والمبالغ المذكورة لا تشمل ضريبة القيمة المضافة.',
      'يُرجى توقيع نسخة من هذا الخطاب وإعادتها تأكيدًا لقبولكم هذه الشروط.',
      'عن {{firm_name}}', 'قبول العميل {{client_name}}: ______________________',
    ],
  },
  {
    id: 'nda-en', category: 'contract', language: 'en',
    name: t('Confidentiality undertaking, English', 'تعهد بالسرية بالإنجليزية'),
    description: t('A short undertaking to keep shared information private.', 'تعهد مختصر بالحفاظ على سرية المعلومات.'),
    title: 'Confidentiality undertaking, {{client_name}}',
    paragraphs: [
      'Dated {{date}}',
      'This undertaking is given to {{client_name}} of {{client_address}} in connection with {{matter_title}}.',
      '1. The recipient will use the information only for the purpose stated above.',
      '2. The recipient will not pass the information to anyone else without written consent.',
      '3. The recipient will return or destroy the information when asked.',
      'Signed: ______________________',
    ],
  },
  {
    id: 'closing-ar', category: 'correspondence', language: 'ar',
    name: t('Closing letter, Arabic', 'خطاب إنهاء العمل بالعربية'),
    description: t('Tells the client that the work is finished.', 'يبلغ العميل بانتهاء العمل.'),
    title: 'إنهاء العمل، {{client_name}}',
    paragraphs: [
      '{{date}}', 'السادة / {{client_name}}', 'الموضوع: {{matter_title}} ({{matter_id}})',
      'يسرنا إبلاغكم بأن العمل المكلفين به قد اكتمل، وسنغلق الملف لدينا ما لم تردنا منكم تعليمات أخرى.',
      'نحتفظ بنسخة من الملف وفق سياسة الحفظ لدى المكتب.', 'مع التقدير،', '{{lead_name}}', '{{firm_name}}',
    ],
  },
]

export const LABELS: Record<string, LocalizedText> = {
  client_name: t('Client name', 'اسم العميل'),
  client_address: t('Client address', 'عنوان العميل'),
  matter_title: t('Matter title', 'عنوان الملف'),
  matter_id: t('Matter reference', 'مرجع الملف'),
  lead_name: t('Lead consultant', 'المستشار المسؤول'),
  firm_name: t('Firm name', 'اسم المكتب'),
  date: t('Date', 'التاريخ'),
}

/** Fills the fields in. A field without a value stays visible as {{field}}. */
export function mergeTemplate(template: Pick<Template, 'language' | 'title' | 'paragraphs'>, source: { client?: DbClient; matter?: DbMatter; date: string }): TemplatePreview {
  const { language } = template
  const { client, matter, date } = source
  const values: Record<string, string | null> = {
    client_name: client?.name[language] ?? null,
    client_address: client ? fullAddress(client)[language] : null,
    matter_title: matter ? matterTitle(matter)[language] : null,
    matter_id: matter?.id ?? null,
    lead_name: matter ? person(matter.lawyer_id).name[language] : null,
    firm_name: db.firm.name[language],
    date: /^\d{4}-\d{2}-\d{2}$/.test(date)
      ? new Intl.DateTimeFormat(`${language}-AE-u-nu-latn-ca-gregory`, { dateStyle: 'long', timeZone: 'Asia/Dubai' })
          .format(new Date(`${date}T12:00:00+04:00`))
      : null,
  }
  const fill = (text: string) => text.replace(/\{\{(\w+)\}\}/g, (field, key: string) => values[key] ?? field)
  const used = new Set([template.title, ...template.paragraphs].flatMap((text) => [...text.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]!)))
  return {
    title: fill(template.title),
    language,
    paragraphs: template.paragraphs.map(fill),
    fields: Object.keys(LABELS).filter((key) => used.has(key)).map((key) => ({ key, label: LABELS[key]!, value: values[key] ?? null })),
  }
}
