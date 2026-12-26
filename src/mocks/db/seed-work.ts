import type { TaskPriority, TaskStatus } from '@/features/tasks/types'
import type { LocalizedText } from '@/lib/types'
import { buyerOf } from '../parties'
import { grossOf, makeLine, sumLines, timeValue, toDuration, type LineDraft } from '../lines'
import { addDays } from './clock'
import { standardRate } from './rates'
import { seedDocuments } from './seed-documents'
import type { DbClient, DbMatter } from './types'
import type { DbEInvoice, DbFundMovement, DbInvoice, DbLine, DbQuotation, DbTask, DbTimeEntry, WorkTables } from './types-work'

// Tasks, time, billing and client funds of the demo. Everything is fictional, and the parts add up:
// billed time is on a real invoice, and every fund balance is the sum of its movements.

const t = (en: string, ar: string): LocalizedText => ({ en, ar })
const pad = (n: number, size = 4) => String(n).padStart(size, '0')
const NONE = t('', '')
const [PARTNER, LAYLA, ACCOUNTANT] = ['usr_002', 'usr_003', 'usr_004'] as const

/** Matter number, days since issue, net AED, paid percentage, days from issue to payment, draft. */
export type InvoiceRow = [number, number, number, number, number, boolean?]

const isOpen = (m: DbMatter) => m.status === 'active' || m.status === 'on_hold'

/** Nobody in the demo works at weekends. */
function workday(date: string): string {
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay()
  return addDays(date, weekday === 6 ? -1 : weekday === 0 ? -2 : 0)
}

const rateOf = (m: DbMatter) => (m.fee?.type === 'hourly' ? m.fee.hourly_rate : standardRate(m.lawyer_id))

// ---------------------------------------------------------------------------------------------

const DISPUTE_TASKS = [
  t('Prepare the reply memorandum', 'إعداد مذكرة الرد'), t('Collect the payment records', 'جمع سجلات الدفع'),
  t('Have the exhibits translated into Arabic', 'ترجمة المستندات إلى العربية'), t('Brief the external advocate', 'إحاطة المحامي الخارجي بالملف'),
  t('Index the evidence bundle', 'فهرسة حافظة المستندات'), t('Prepare the hearing summary for the client', 'إعداد ملخص الجلسة للعميل'),
]
const CONTRACT_TASKS = [
  t('Review the other side’s comments', 'مراجعة ملاحظات الطرف الآخر'), t('Redraft the termination clause', 'إعادة صياغة بند الإنهاء'),
  t('Check the counterparty’s licence', 'التحقق من رخصة الطرف المقابل'), t('Prepare the signing copies', 'إعداد نسخ التوقيع'),
  t('Confirm the payment terms with the client', 'تأكيد شروط الدفع مع العميل'),
]
const ADVICE_TASKS = [
  t('Research the applicable rules', 'البحث في القواعد المطبقة'), t('Draft the advice memorandum', 'صياغة مذكرة الاستشارة'),
  t('Ask the client for the missing documents', 'طلب المستندات الناقصة من العميل'), t('Review the draft with the partner', 'مراجعة المسودة مع الشريك'),
  t('Prepare a one-page summary for the client', 'إعداد ملخص من صفحة واحدة للعميل'),
]
const tasksFor = (m: DbMatter) =>
  m.type === 'litigation' || m.type === 'arbitration' ? DISPUTE_TASKS : m.type === 'contract' ? CONTRACT_TASKS : ADVICE_TASKS

const CHECKLIST = [
  t('Read the file', 'قراءة الملف'), t('Prepare a first draft', 'إعداد مسودة أولى'), t('Have it reviewed', 'عرضها للمراجعة'),
]
const DUE = [-9, 0, 4, -3, 11, 2, 0, 18, 7, -1, 25, 5, 14]
const STATUSES: TaskStatus[] = ['todo', 'in_progress', 'todo', 'in_review', 'done', 'todo', 'in_progress', 'done']
const PRIORITIES: TaskPriority[] = ['normal', 'high', 'normal', 'urgent', 'low', 'normal', 'high']

function seedTasks(now: string, matters: DbMatter[]): DbTask[] {
  const open = matters.filter(isOpen)
  return Array.from({ length: 60 }, (_, i): DbTask => {
    const matter = open[i % open.length]!
    const titles = tasksFor(matter)
    const status = STATUSES[i % STATUSES.length]!
    const due_on = i % 11 === 10 ? null : addDays(now, DUE[i % DUE.length]!)
    // A task is never created after it was due.
    const age = Math.max(3 + ((i * 5) % 24), 4 - Math.min(DUE[i % DUE.length]!, 0))
    const created = workday(addDays(now, -age))
    const created_on = created < matter.opened_on ? matter.opened_on : created
    const helper = matter.team_ids[0]
    const assignee_id = i % 4 === 3 && helper ? helper : matter.lawyer_id
    const length = i % 3 === 0 ? 3 : 0
    const done = status === 'done' ? 3 : i % 2 ? 2 : 1
    return {
      id: `TSK-${pad(i + 1)}`,
      title: titles[(i + Math.trunc(i / open.length) * 2) % titles.length]!,
      description: NONE,
      matter_id: matter.id,
      assignee_id,
      priority: PRIORITIES[i % PRIORITIES.length]!,
      due_on,
      status,
      checklist: CHECKLIST.slice(0, length).map((text, n) => ({ id: `CI-${n + 1}`, text, done: n < done })),
      comments: i % 6 === 0
        ? [{
            id: 'CM-1', by: PARTNER, at: `${created_on}T13:20:00+04:00`,
            text: t('Please keep the client informed about this one.', 'يُرجى إبقاء العميل على اطلاع بهذا الأمر.'),
          }]
        : [],
      document_ids: [],
      origin: null,
      created_by: i % 5 === 0 ? PARTNER : matter.lawyer_id,
      created_at: `${created_on}T09:40:00+04:00`,
      completed_at: status === 'done' ? `${now}T08:30:00+04:00` : null,
    }
  })
}

// ---------------------------------------------------------------------------------------------

const WORK: LocalizedText[] = [
  t('Reviewed the documents received from the client', 'مراجعة المستندات الواردة من العميل'),
  t('Drafted and revised the main document', 'صياغة المستند الرئيسي وتنقيحه'),
  t('Call with the client about the next steps', 'مكالمة مع العميل بشأن الخطوات التالية'),
  t('Legal research and internal note', 'بحث قانوني ومذكرة داخلية'),
  t('Correspondence with the other side', 'مراسلات مع الطرف الآخر'),
]

/** Two recent entries for each open matter. None of them is billed yet. */
function seedRecentTime(now: string, matters: DbMatter[]): Omit<DbTimeEntry, 'id'>[] {
  const recent = matters.filter(isOpen).flatMap((m, i) =>
    [0, 1].map((n): Omit<DbTimeEntry, 'id'> => {
      const date = workday(addDays(now, -(n * 9 + (i % 5))))
      const rejected = m.lawyer_id === LAYLA && i % 5 === 3 && n === 0
      const status = n === 1 || i % 5 > 2 ? 'approved' : i % 5 === 0 ? 'draft' : 'submitted'
      return {
        matter_id: m.id,
        lawyer_id: m.lawyer_id,
        task_id: null,
        worked_on: date < m.opened_on ? m.opened_on : date,
        minutes: 45 + ((i * 7 + n * 11) % 13) * 15,
        hourly_rate: rateOf(m),
        description: WORK[(i + n * 2) % WORK.length]!,
        billable: true,
        status: rejected ? 'rejected' : status,
        rejection: rejected
          ? { reason: t('Please say which documents were reviewed', 'يُرجى ذكر المستندات التي روجعت'), by: PARTNER, at: `${now}T08:15:00+04:00` }
          : null,
      }
    }),
  )
  const own = matters.filter((m) => m.lawyer_id === LAYLA && m.status === 'active' && !m.confidential)
  const unpaid = own.slice(0, 2).map((m, n): Omit<DbTimeEntry, 'id'> => ({
    matter_id: m.id, lawyer_id: LAYLA, task_id: null, worked_on: workday(addDays(now, -n)), minutes: 30, hourly_rate: rateOf(m),
    description: t('File opening and administration', 'فتح الملف والأعمال الإدارية'), billable: false, status: 'draft', rejection: null,
  }))
  return [...recent, ...unpaid]
}

const RECENT_EXPENSES: [number, number, number, string, LocalizedText][] = [
  [5, 12, 1850, 'standard', t('Certified translation of the expert report', 'ترجمة معتمدة لتقرير الخبير')],
  [5, 20, 5000, 'out_of_scope', t('Court fee paid on the client’s behalf', 'رسوم محكمة مدفوعة نيابةً عن العميل')],
  [9, 8, 320, 'standard', t('Courier', 'خدمة توصيل')],
  [16, 15, 4200, 'standard', t('Court reporter for the procedural hearing', 'تدوين محضر الجلسة الإجرائية')],
  [21, 10, 950, 'standard', t('Notary attestation', 'تصديق لدى كاتب العدل')],
  [30, 6, 780, 'standard', t('Survey of the damaged goods', 'معاينة البضائع')],
  [36, 5, 260, 'standard', t('Printing of the evidence bundle', 'طباعة حافظة المستندات')],
]

const FEE_NAMES = {
  fixed: t('Agreed fixed fee', 'الأتعاب الثابتة المتفق عليها'),
  other: t('Other professional services in the period', 'خدمات مهنية أخرى خلال الفترة'),
  expense: t('Courier and copying', 'توصيل ونسخ مستندات'),
}

const monthName = (month: string, language: string) =>
  new Intl.DateTimeFormat(`${language}-AE-u-nu-latn-ca-gregory`, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`))

/** The firm in the demo has started before it has to. */
const E_INVOICE_START = 120
/** Its provider, and its number there: the first ten digits of its TRN. */
const VIA = { provider: 'Example E-Invoicing Provider', participant_id: '1000000000' }
/** By days since the issue: what the first answer was, and whether it was put right afterwards. */
const REJECTED: Record<number, { reason: LocalizedText; corrected: boolean }> = {
  76: { reason: t('The tax registration number of the buyer does not match the register', 'رقم التسجيل الضريبي للمشتري لا يطابق السجل'), corrected: true },
  36: { reason: t('The electronic address of the buyer was not found', 'لم يُعثر على العنوان الإلكتروني للمشتري'), corrected: false },
}
const [WAITING, NOT_SENT] = [24, 12]

/** What people recorded about the e-invoice of an issued invoice. */
function seedEInvoice(now: string, age: number, k: number, consumer: boolean): DbEInvoice {
  if (age > E_INVOICE_START) return { exempt: 'before_start', attempts: [] }
  if (consumer) return { exempt: 'consumer', attempts: [] }
  if (age < NOT_SENT) return { exempt: null, attempts: [] }
  const attempt = (sent: number, answer: 'accepted' | 'rejected' | null, reason: LocalizedText | null = null): DbEInvoice['attempts'][number] => {
    const [sent_on, on] = [addDays(now, -sent), addDays(now, 1 - sent)]
    return {
      ...VIA, sent_on, reference: `PRV-${880_000 + k * 419 + sent}`, by: ACCOUNTANT, at: `${sent_on}T13:00:00+04:00`,
      answer: answer && { outcome: answer, on, reason, by: ACCOUNTANT, at: `${on}T09:20:00+04:00` },
    }
  }
  const rejected = REJECTED[age]
  if (rejected) return { exempt: null, attempts: [attempt(age - 1, 'rejected', rejected.reason), ...(rejected.corrected ? [attempt(age - 5, 'accepted')] : [])] }
  return { exempt: null, attempts: [attempt(age - 1, age === WAITING ? null : 'accepted')] }
}

function seedInvoices(now: string, matters: DbMatter[], rows: InvoiceRow[], timeEntries: DbTimeEntry[], expenses: WorkTables['expenses'], isConsumer: (clientId: string) => boolean): DbInvoice[] {
  const used = new Map<string, number>()
  let receipts = 0
  return rows.map(([m, age, aed, paidPercent, paidAfter, draft = false], k): DbInvoice => {
    const matter = matters[m - 1]!
    const issued_on = addDays(now, -age)
    let left = aed * 100
    const lines: DbLine[] = []
    const add = (kind: LineDraft['kind'], source_id: string | null, description: LocalizedText, quantity: string, unit_price: number) => {
      lines.push(makeLine(`L${lines.length + 1}`, {
        kind, source_id, description, quantity, unit_price, discount_type: 'none', discount_value: '', tax_category: 'standard', tax_rate: 500,
      }))
      left -= grossOf(kind, quantity, unit_price)!
    }
    const { fee } = matter
    if (fee?.type === 'fixed') {
      const amount = Math.min(left, fee.amount - (used.get(matter.id) ?? 0))
      if (amount > 0) {
        used.set(matter.id, (used.get(matter.id) ?? 0) + amount)
        add('fixed', matter.id, FEE_NAMES.fixed, '1', amount)
      }
    } else if (fee?.type === 'milestone') {
      fee.milestones.forEach((milestone, i) => {
        const source = `${matter.id}/M${i + 1}`
        // Milestones are reached in order, so a later one never goes first.
        if (used.has(source) || milestone.amount > left || (i > 0 && !used.has(`${matter.id}/M${i}`))) return
        used.set(source, milestone.amount)
        add('milestone', source, milestone.title, '1', milestone.amount)
      })
    } else if (fee?.type === 'retainer' && fee.monthly_amount <= left) {
      const month = issued_on.slice(0, 7)
      add('retainer', `${matter.id}/${month}`, t(`Monthly retainer, ${monthName(month, 'en')}`, `الأتعاب الشهرية، ${monthName(month, 'ar')}`), '1', fee.monthly_amount)
    }
    if (!draft) {
      for (const [n, minutes] of [150 + (k % 4) * 30, 60 + (k % 3) * 30].entries()) {
        const worked = workday(addDays(issued_on, -(6 + n * 7)))
        if (timeValue(minutes, rateOf(matter)) > left || worked < matter.opened_on) continue
        const entry: DbTimeEntry = {
          id: `TIME-${pad(timeEntries.length + 1)}`, matter_id: matter.id, lawyer_id: matter.lawyer_id, task_id: null, worked_on: worked,
          minutes, hourly_rate: rateOf(matter), description: WORK[(k + n) % WORK.length]!, billable: true, status: 'billed', rejection: null,
        }
        timeEntries.push(entry)
        add('time', entry.id, entry.description, toDuration(minutes), entry.hourly_rate)
      }
      if (k % 4 === 0 && left >= 45_000) {
        const id = `EXP-${pad(expenses.length + 1)}`
        expenses.push({ id, matter_id: matter.id, spent_on: addDays(issued_on, -4), description: FEE_NAMES.expense, amount: 45_000, tax_category: 'standard', created_by: ACCOUNTANT })
        add('expense', id, FEE_NAMES.expense, '1', 45_000)
      }
    }
    if (left > 0) add('other', null, FEE_NAMES.other, '1', left)

    const totals = sumLines(lines)
    const created_by = matter.confidential ? PARTNER : ACCOUNTANT
    const paid_on = addDays(issued_on, paidAfter)
    return {
      id: `INV-${issued_on.slice(0, 4)}-${pad(k + 1)}`,
      matter_id: matter.id,
      issued_on,
      due_on: addDays(issued_on, 30),
      supply_date: draft ? now : issued_on,
      terms_days: 30,
      draft,
      cancelled: null,
      ...totals,
      lines,
      notes: NONE,
      quotation_id: null,
      payment_means: 'bank_transfer',
      payments: paidPercent
        ? [{
            id: `RCT-${pad(++receipts)}`, paid_on, amount: (totals.total * paidPercent) / 100,
            method: k % 5 === 2 ? 'cheque' : 'bank_transfer', reference: k % 5 === 2 ? `CHQ-${410_000 + k * 37}` : `FT-${7_300_000 + k * 1931}`,
            by: ACCOUNTANT, movement_id: null,
          }]
        : [],
      e_invoice: draft ? null : seedEInvoice(now, age, k, isConsumer(matter.client_id)),
      created_by,
      created_at: `${addDays(issued_on, -1)}T10:00:00+04:00`,
      issued_by: draft ? null : PARTNER,
      log: [
        { text: t('Draft created', 'أُنشئت المسودة'), by: created_by, at: `${addDays(issued_on, -1)}T10:00:00+04:00` },
        ...(draft ? [] : [{ text: t('Invoice issued', 'صدرت الفاتورة'), by: PARTNER, at: `${issued_on}T11:00:00+04:00` }]),
        ...(paidPercent ? [{ text: t('Payment recorded', 'سُجّلت دفعة'), by: ACCOUNTANT, at: `${paid_on}T12:00:00+04:00` }] : []),
      ],
    }
  })
}

// ---------------------------------------------------------------------------------------------

function seedQuotations(now: string, matters: DbMatter[], invoices: DbInvoice[]): DbQuotation[] {
  const make = (
    n: number, m: number, age: number, valid: number, status: DbQuotation['status'], title: LocalizedText,
    work: [LocalizedText, string, number][],
  ): DbQuotation => {
    const created_on = addDays(now, -age)
    const lines = work.map(([description, quantity, aed], i) =>
      makeLine(`L${i + 1}`, {
        kind: 'other', source_id: null, description, quantity, unit_price: aed * 100, discount_type: i === 1 ? 'percent' : 'none',
        discount_value: i === 1 ? '10' : '', tax_category: 'standard', tax_rate: 500,
      }))
    return {
      id: `QUO-${created_on.slice(0, 4)}-${pad(n)}`, matter_id: matters[m - 1]!.id, title, created_on, valid_until: addDays(now, valid),
      status, lines, ...sumLines(lines), notes: NONE, invoice_id: null, created_by: ACCOUNTANT,
      sent_at: status === 'draft' ? null : `${addDays(created_on, 1)}T10:00:00+04:00`,
      accepted_at: status === 'accepted' || status === 'converted' ? `${addDays(created_on, 4)}T10:00:00+04:00` : null,
    }
  }
  const [REVIEW, DRAFTING, MEETING] = [t('Document review', 'مراجعة المستندات'), t('Drafting', 'الصياغة'), t('Meeting with the client', 'اجتماع مع العميل')]
  // Turned into the invoice for the same matter, so both carry the same lines.
  const invoice = invoices[26]!
  const converted = make(1, 32, 34, -4, 'converted', t('Governance review', 'مراجعة الحوكمة'), [])
  converted.lines = invoice.lines.map((line) => ({ ...line, kind: 'other', source_id: null }))
  Object.assign(converted, sumLines(converted.lines), { invoice_id: invoice.id })
  invoice.quotation_id = converted.id
  return [
    converted,
    make(2, 24, 50, -20, 'sent', t('Additional distributor terms', 'شروط إضافية للموزع'), [[DRAFTING, '1', 9500]]),
    make(3, 19, 26, 12, 'declined', t('Staff policy pack', 'حزمة سياسات الموظفين'), [[DRAFTING, '3', 4200], [REVIEW, '2', 1500]]),
    make(4, 34, 11, 19, 'accepted', t('Returns policy', 'سياسة الإرجاع'), [[DRAFTING, '1', 6800], [REVIEW, '1', 2400], [MEETING, '2', 750]]),
    make(5, 25, 6, 24, 'sent', t('Mortgage release support', 'دعم فك الرهن'), [[REVIEW, '1', 5200], [MEETING, '2', 900]]),
    make(6, 22, 1, 29, 'draft', t('Driver handbook', 'دليل السائقين'), [[DRAFTING, '1', 12_000], [REVIEW, '1', 3000]]),
  ]
}

// ---------------------------------------------------------------------------------------------

type MovementRow = [m: number, type: DbFundMovement['type'], age: number, aed: number, status: DbFundMovement['status'], by: string, reason: LocalizedText]

const COURT = t('Money on account for court and expert fees', 'مبلغ تحت الحساب لرسوم المحكمة والخبرة')
const PURCHASE = t('Purchase money held until completion', 'مبلغ الشراء محتجز حتى إتمام البيع')

const MOVEMENTS: MovementRow[] = [
  [1, 'deposit', 530, 20_000, 'posted', ACCOUNTANT, t('Money on account for registration fees', 'مبلغ تحت الحساب لرسوم التسجيل')],
  [1, 'refund', 455, 20_000, 'posted', ACCOUNTANT, t('Unused money returned at the end of the matter', 'إعادة المبلغ غير المستخدم عند انتهاء العمل')],
  [25, 'deposit', 130, 150_000, 'posted', ACCOUNTANT, PURCHASE],
  [16, 'deposit', 120, 50_000, 'posted', ACCOUNTANT, t('Money on account for arbitration fees', 'مبلغ تحت الحساب لرسوم التحكيم')],
  [16, 'disbursement', 100, 35_000, 'posted', ACCOUNTANT, t('Advance on costs paid to the arbitration center', 'دفعة مقدمة لمركز التحكيم على حساب التكاليف')],
  [5, 'deposit', 90, 40_000, 'posted', ACCOUNTANT, COURT],
  [25, 'transfer', 87, 43_050, 'posted', ACCOUNTANT, t('Payment of our invoice from money held', 'سداد فاتورتنا من المبلغ المحتجز')],
  [5, 'disbursement', 70, 12_500, 'posted', ACCOUNTANT, t('Fee of the court-appointed expert', 'أتعاب الخبير المنتدب من المحكمة')],
  [25, 'disbursement', 60, 25_000, 'posted', ACCOUNTANT, t('Registration deposit paid for the purchase', 'سداد عربون التسجيل الخاص بالشراء')],
  [30, 'deposit', 50, 60_000, 'posted', ACCOUNTANT, t('Money on account for the freight dispute', 'مبلغ تحت الحساب لنزاع أجور الشحن')],
  [8, 'deposit', 45, 30_000, 'posted', ACCOUNTANT, COURT],
  [28, 'deposit', 40, 15_000, 'posted', PARTNER, COURT],
  [16, 'disbursement', 30, 2000, 'posted', ACCOUNTANT, t('Hearing room booking', 'حجز قاعة الجلسة')],
  [16, 'reversal', 28, 2000, 'posted', ACCOUNTANT, t('The booking was cancelled and the money came back', 'أُلغي الحجز وأُعيد المبلغ')],
  [8, 'refund', 14, 8000, 'rejected', ACCOUNTANT, t('Client asked for part of the money back', 'طلب العميل استرداد جزء من المبلغ')],
  [5, 'disbursement', 2, 5000, 'pending', PARTNER, t('Supplementary fee of the expert', 'أتعاب تكميلية للخبير')],
  [25, 'refund', 1, 10_000, 'pending', ACCOUNTANT, t('Excess purchase money to be returned', 'إعادة الزائد من مبلغ الشراء')],
]

function seedMovements(now: string, matters: DbMatter[], invoices: DbInvoice[]): DbFundMovement[] {
  return MOVEMENTS.map(([m, type, age, aed, status, by, reason], i): DbFundMovement => {
    const matter = matters[m - 1]!
    const date = addDays(now, -age)
    const id = `CFM-${pad(i + 1)}`
    const incoming = type === 'deposit' || type === 'reversal'
    const invoice = type === 'transfer' ? invoices.find((row) => row.matter_id === matter.id && row.total === aed * 100)! : null
    if (invoice) {
      // The transfer is the payment of that invoice, so both say the same thing.
      Object.assign(invoice.payments[0]!, { paid_on: date, method: 'client_funds', reference: id, movement_id: id })
    }
    const decided = status !== 'pending'
    return {
      id, client_id: matter.client_id, matter_id: matter.id, type, direction: incoming ? 'in' : 'out', amount: aed * 100, date, reason,
      reference: `${{ deposit: 'DEP', disbursement: 'PAY', refund: 'REF', transfer: 'TRF', reversal: 'REV' }[type]}-${52_100 + i * 13}`,
      invoice_id: invoice?.id ?? null,
      status,
      requested_by: by,
      requested_at: `${date}T10:00:00+04:00`,
      decided_by: decided && type !== 'deposit' ? PARTNER : null,
      decided_at: decided ? `${date}T${type === 'deposit' ? '10:00' : '14:30'}:00+04:00` : null,
      rejection: status === 'rejected' ? t('Keep the money until the appeal is decided', 'يُحتفظ بالمبلغ حتى صدور حكم الاستئناف') : null,
      reverses: type === 'reversal' ? `CFM-${pad(i)}` : null,
    }
  })
}

// ---------------------------------------------------------------------------------------------

export function seedWork(now: string, matters: DbMatter[], clients: DbClient[], rows: InvoiceRow[]): WorkTables {
  const clientOf = (id: string) => clients.find((c) => c.id === id)!
  const timeEntries: DbTimeEntry[] = seedRecentTime(now, matters).map((entry, i) => ({ ...entry, id: `TIME-${pad(i + 1)}` }))
  const expenses: WorkTables['expenses'] = RECENT_EXPENSES.map(([m, age, aed, tax_category, description], i) => ({
    id: `EXP-${pad(i + 1)}`, matter_id: matters[m - 1]!.id, spent_on: addDays(now, -age), description, amount: aed * 100, tax_category, created_by: ACCOUNTANT,
  }))
  const invoices = seedInvoices(now, matters, rows, timeEntries, expenses, (id) => !buyerOf(clientOf(id)).in_business)
  const fundMovements = seedMovements(now, matters, invoices)
  const quotations = seedQuotations(now, matters, invoices)
  const tasks = seedTasks(now, matters)
  const { folders, documents } = seedDocuments(now, matters)
  // A few tasks carry a document of their own matter.
  for (const task of tasks) {
    const document = documents.find((d) => d.matter_id === task.matter_id && !d.archived)
    if (document && Number(task.id.slice(4)) % 3 === 1) task.document_ids.push(document.id)
  }

  // Part of a recent invoice was credited.
  const credited = invoices[27]!
  const line = makeLine('L1', {
    ...credited.lines[0]!, kind: 'other', source_id: credited.lines[0]!.id, quantity: '1', unit_price: 120_000,
  })
  const issued_on = addDays(now, -6)
  const creditNotes: WorkTables['creditNotes'] = [{
    id: `CRN-${issued_on.slice(0, 4)}-0001`, invoice_id: credited.id, issued_on, kind: 'price_changed', occurred_on: addDays(now, -8), lines: [line], ...sumLines([line]), by: PARTNER,
    e_invoice: { exempt: null, attempts: [] },
    reason: t('Time was charged twice for the same meeting', 'احتُسب وقت الاجتماع نفسه مرتين'),
  }]
  credited.log.push({ text: t('Credit note issued', 'صدر إشعار دائن'), by: PARTNER, at: `${issued_on}T12:00:00+04:00` })

  const firm: WorkTables['firm'] = {
    name: t('Apex Aora Legal Consultancy', 'إيبكس أورا للاستشارات القانونية'),
    address: t('Office 000, Example Tower, Business Bay', 'مكتب 000، برج المثال، الخليج التجاري'),
    city: t('Dubai', 'دبي'),
    emirate: 'dubai',
    trn: '100000000000003',
    licence: '000000',
    phone: '+971 4 555 0000',
    email: 'accounts@apexaora.example',
    bank: {
      name: t('Example Bank', 'بنك المثال'), account_name: t('Apex Aora Legal Consultancy', 'إيبكس أورا للاستشارات القانونية'),
      iban: 'AE00 0000 0000 0000 0000 000', swift: 'EXAMPLEXX',
    },
    placeholder: true,
  }
  for (const paper of [...invoices.filter((i) => !i.draft), ...creditNotes]) {
    const { matter_id } = 'invoice_id' in paper ? credited : paper
    paper.firm = structuredClone(firm)
    paper.buyer = buyerOf(clientOf(matters.find((m) => m.id === matter_id)!.client_id))
  }

  return {
    firm,
    eInvoicing: { ...VIA, starts_on: addDays(now, -E_INVOICE_START), send_within_days: 14 },
    taxCategories: [
      { code: 'standard', name: t('Standard rate', 'النسبة الأساسية'), rate: '5.00' },
      { code: 'zero', name: t('Zero rate', 'نسبة الصفر'), rate: '0.00' },
      { code: 'exempt', name: t('Exempt', 'معفى'), rate: '0.00' },
      { code: 'out_of_scope', name: t('Out of scope', 'خارج نطاق الضريبة'), rate: '0.00' },
    ],
    folders,
    documents,
    uploads: [],
    tasks,
    timers: [],
    timeEntries,
    expenses,
    invoices,
    creditNotes,
    quotations,
    fundMovements,
    idempotency: {},
  }
}
