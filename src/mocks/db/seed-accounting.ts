import type { AccountType } from '@/features/accounting/types'
import type { LocalizedText } from '@/lib/types'
import { vatAt } from '../lines'
import { addDays } from './clock'
import type { DbAccount, DbJournalEntry, DbJournalLine, DbOfficeExpense, DbSupplierInvoice, OfficeTables } from './types-office'

// The chart of accounts, the entries typed by hand and the costs of the office. Invoices, payments and client
// money are not repeated here: their entries are worked out in ledger.ts. Everything is fictional.

const t = (en: string, ar: string): LocalizedText => ({ en, ar })
const NONE = t('', '')
const pad = (n: number, size = 4) => String(n).padStart(size, '0')
const [PARTNER, ACCOUNTANT] = ['usr_002', 'usr_004'] as const

/** Accounts that automatic entries use. */
export const ACCOUNT = {
  bank: '1110', petty: '1120', clientBank: '1210', receivable: '1310', inputVat: '1320',
  salariesPayable: '2120', outputVat: '2210', clientOwed: '2310', capital: '3100',
  fees: '4100', recharged: '4200', salaries: '5100', clientCosts: '5910', advocates: '5920',
} as const

type Flag = 'group' | 'system' | 'control' | 'client'
const CHART: [code: string, parent: string | null, type: AccountType, en: string, ar: string, ...flags: Flag[]][] = [
  ['1000', null, 'asset', 'Assets', 'الأصول', 'group'],
  ['1100', '1000', 'asset', 'Cash and bank of the firm', 'نقد المكتب وحساباته البنكية', 'group'],
  ['1110', '1100', 'asset', 'Firm bank account', 'الحساب البنكي للمكتب', 'system'],
  ['1120', '1100', 'asset', 'Petty cash', 'الصندوق النثري', 'system'],
  ['1200', '1000', 'asset', 'Client money', 'أموال العملاء', 'group', 'client'],
  ['1210', '1200', 'asset', 'Client bank account', 'الحساب البنكي لأموال العملاء', 'system', 'control', 'client'],
  ['1300', '1000', 'asset', 'Receivables', 'الذمم المدينة', 'group'],
  ['1310', '1300', 'asset', 'Clients, unpaid invoices', 'العملاء، فواتير غير مسددة', 'system', 'control'],
  ['1320', '1300', 'asset', 'VAT paid on costs', 'ضريبة مدفوعة على المصروفات', 'system', 'control'],
  ['1330', '1300', 'asset', 'Prepaid rent', 'إيجار مدفوع مقدمًا'],
  ['1500', '1000', 'asset', 'Equipment', 'المعدات', 'group'],
  ['1510', '1500', 'asset', 'Office equipment, at cost', 'معدات المكتب، بالتكلفة'],
  ['1520', '1500', 'asset', 'Accumulated depreciation', 'مجمع الإهلاك'],
  ['2000', null, 'liability', 'Liabilities', 'الالتزامات', 'group'],
  ['2100', '2000', 'liability', 'Payables', 'الذمم الدائنة', 'group'],
  ['2110', '2100', 'liability', 'Suppliers', 'الموردون'],
  ['2120', '2100', 'liability', 'Salaries payable', 'رواتب مستحقة الدفع', 'system', 'control'],
  ['2200', '2000', 'liability', 'VAT', 'ضريبة القيمة المضافة', 'group'],
  ['2210', '2200', 'liability', 'VAT charged on invoices', 'ضريبة محصلة على الفواتير', 'system', 'control'],
  ['2220', '2200', 'liability', 'VAT settled with the authority', 'ضريبة مسددة للهيئة'],
  ['2300', '2000', 'liability', 'Client money held', 'أموال محتجزة للعملاء', 'group', 'client'],
  ['2310', '2300', 'liability', 'Owed to clients, money held', 'مستحق للعملاء، أموال محتجزة', 'system', 'control', 'client'],
  ['3000', null, 'equity', 'Equity', 'حقوق الملكية', 'group'],
  ['3100', '3000', 'equity', 'Capital of the partners', 'رأس مال الشركاء'],
  ['3200', '3000', 'equity', 'Drawings of the partners', 'مسحوبات الشركاء'],
  ['4000', null, 'revenue', 'Revenue', 'الإيرادات', 'group'],
  ['4100', '4000', 'revenue', 'Professional fees', 'أتعاب مهنية', 'system', 'control'],
  ['4200', '4000', 'revenue', 'Costs recharged to clients', 'مصروفات معاد تحميلها على العملاء', 'system', 'control'],
  ['4900', '4000', 'revenue', 'Other income', 'إيرادات أخرى'],
  ['5000', null, 'expense', 'Expenses', 'المصروفات', 'group'],
  ['5100', '5000', 'expense', 'Salaries', 'الرواتب', 'system', 'control'],
  ['5200', '5000', 'expense', 'Rent', 'الإيجار'],
  ['5210', '5000', 'expense', 'Utilities and telephone', 'المرافق والهاتف'],
  ['5220', '5000', 'expense', 'Software and equipment support', 'البرمجيات والدعم الفني'],
  ['5230', '5000', 'expense', 'Office supplies', 'مستلزمات مكتبية'],
  ['5240', '5000', 'expense', 'Licences and government fees', 'الرخص والرسوم الحكومية'],
  ['5250', '5000', 'expense', 'Insurance', 'التأمين'],
  ['5260', '5000', 'expense', 'Training and books', 'التدريب والكتب'],
  ['5270', '5000', 'expense', 'Bank charges', 'رسوم بنكية'],
  ['5290', '5000', 'expense', 'Marketing, old account', 'التسويق، حساب قديم'],
  ['5300', '5000', 'expense', 'Depreciation', 'الإهلاك'],
  ['5900', '5000', 'expense', 'Costs of client work', 'تكاليف أعمال العملاء', 'group'],
  ['5910', '5900', 'expense', 'Costs paid for clients', 'مصروفات مدفوعة لصالح العملاء', 'system', 'control'],
  ['5920', '5900', 'expense', 'External advocates', 'المحامون الخارجيون', 'system', 'control'],
]
const INACTIVE = ['5290']

export const accountId = (code: string) => `ACC-${code}`

const chart = (): DbAccount[] =>
  CHART.map(([code, parent, type, en, ar, ...flags]) => ({
    id: accountId(code), code, name: t(en, ar), type, parent_id: parent && accountId(parent), active: !INACTIVE.includes(code),
    group: flags.includes('group'), system: flags.includes('system') || parent === null, control: flags.includes('control'),
    client_money: flags.includes('client'),
  }))

const debit = (code: string, aed: number, note = NONE): DbJournalLine => ({ account_id: accountId(code), debit: aed * 100, credit: 0, note })
const credit = (code: string, aed: number, note = NONE): DbJournalLine => ({ account_id: accountId(code), debit: 0, credit: aed * 100, note })

/** The first day of the month that lies this many months back. */
export function monthsBack(now: string, months: number): string {
  const [year, month] = now.split('-').map(Number) as [number, number]
  return new Date(Date.UTC(year, month - 1 - months, 1)).toISOString().slice(0, 10)
}

const FIRST_MONTH = 12

function seedJournal(now: string): DbJournalEntry[] {
  const rows: { date: string; description: LocalizedText; reference: string; lines: DbJournalLine[]; draft?: boolean; reverses?: number }[] = [
    {
      date: monthsBack(now, 18), description: t('Opening balances', 'الأرصدة الافتتاحية'), reference: 'OPEN',
      lines: [debit(ACCOUNT.bank, 610_000), debit('1510', 96_000), credit(ACCOUNT.capital, 706_000)],
    },
    {
      date: addDays(monthsBack(now, FIRST_MONTH), 2), description: t('Petty cash filled up', 'تغذية الصندوق النثري'), reference: 'CHQ-20011',
      lines: [debit(ACCOUNT.petty, 6000), credit(ACCOUNT.bank, 6000)],
    },
    ...[9, 6, 3].map((months, i) => ({
      date: addDays(monthsBack(now, months), 27), description: t('Depreciation for the quarter', 'إهلاك الربع'), reference: `DEP-${i + 1}`,
      lines: [debit('5300', 4800), credit('1520', 4800)],
    })),
    {
      date: addDays(monthsBack(now, 1), 4), description: t('Insurance booked to the wrong month', 'تأمين قُيد في شهر خاطئ'), reference: 'INS-88',
      lines: [debit('5250', 2400), credit('2110', 2400)],
    },
    {
      date: addDays(monthsBack(now, 1), 9), description: t('Reversal: insurance booked to the wrong month', 'عكس: تأمين قُيد في شهر خاطئ'), reference: 'INS-88',
      lines: [debit('2110', 2400), credit('5250', 2400)], reverses: 6,
    },
    {
      date: now, description: t('Rent paid in advance', 'إيجار مدفوع مقدمًا'), reference: 'RENT-NEXT', draft: true,
      lines: [debit('1330', 7500), credit(ACCOUNT.bank, 7500)],
    },
  ]
  return rows.map((row, i): DbJournalEntry => ({
    id: `JE-${pad(i + 1)}`, date: row.date, description: row.description, reference: row.reference, status: row.draft ? 'draft' : 'posted',
    lines: row.lines, reverses: row.reverses ? `JE-${pad(row.reverses)}` : null, created_by: ACCOUNTANT, created_at: `${row.date}T09:00:00+04:00`,
    posted_by: row.draft ? null : ACCOUNTANT, posted_at: row.draft ? null : `${row.date}T09:10:00+04:00`,
  }))
}

type Cost = [day: number, code: string, payee: string, description: LocalizedText, aed: number, tax: 'standard' | 'exempt' | 'out_of_scope', petty?: boolean]
const MONTHLY: Cost[] = [
  [0, '5200', 'Example Tower Management', t('Office rent', 'إيجار المكتب'), 7500, 'standard'],
  [6, '5210', 'Example Telecom', t('Telephone and internet', 'الهاتف والإنترنت'), 940, 'standard'],
  [10, '5220', 'Example Software FZ-LLC', t('Practice software', 'برمجيات المكتب'), 1250, 'standard'],
]
const SOMETIMES: Cost[] = [
  [14, '5230', 'Example Stationers', t('Paper and toner', 'ورق وحبر'), 380, 'standard', true],
  [16, '5260', 'Example Legal Books', t('Law reports', 'مجموعات أحكام'), 620, 'exempt'],
  [18, '5240', 'Example Licensing Office', t('Renewal of permits', 'تجديد التصاريح'), 1800, 'out_of_scope'],
  [20, '5250', 'Example Insurance PSC', t('Professional indemnity instalment', 'قسط تأمين المسؤولية المهنية'), 2100, 'standard'],
]

function seedExpenses(now: string): DbOfficeExpense[] {
  const rows = Array.from({ length: FIRST_MONTH + 1 }, (_, i) => FIRST_MONTH - i)
    .flatMap((months) => [...MONTHLY, SOMETIMES[months % SOMETIMES.length]!].map((cost) => ({ cost, date: addDays(monthsBack(now, months), cost[0]) })))
    .filter((row) => row.date <= now)
  return rows.map(({ cost: [, code, payee, description, aed, tax, petty], date }, i): DbOfficeExpense => {
    const rate = tax === 'standard' ? 500 : 0
    return {
      id: `OEX-${pad(i + 1)}`, date, payee, description, account_id: accountId(code), paid_from: accountId(petty ? ACCOUNT.petty : ACCOUNT.bank),
      reference: `SUP-${3100 + i * 7}`, net: aed * 100, tax_category: tax, tax_rate: rate, vat: vatAt(aed * 100, rate), receipt: null, supplier_invoice_id: null,
      created_by: ACCOUNTANT, created_at: `${date}T12:00:00+04:00`, reversed: null,
    }
  })
}

type Bill = [supplier: string, number: string, age: number, dueIn: number | null, aed: number, tax: 'standard' | 'exempt', refused?: LocalizedText]
const BILLS: Bill[] = [
  ['Example Legal Books', 'LB-7705', 35, -5, 620, 'exempt'],
  ['Example Event Hall LLC', 'EH-0312', 21, 9, 3500, 'standard', t('We never ordered this hall', 'لم نحجز هذه القاعة')],
  ['Example IT Support LLC', 'ITS-4471', 9, 21, 1850, 'standard'],
  ['Example Cleaning Services LLC', 'CLN-1180', 4, null, 900, 'standard'],
]

/** Invoices of suppliers that are still to be paid, one that was refused, and one that is the last telephone bill. */
function seedBills(now: string, paid: DbOfficeExpense): DbSupplierInvoice[] {
  const rows = BILLS.map(([supplier, number, age, dueIn, aed, tax, refused], i): DbSupplierInvoice => {
    const rate = tax === 'standard' ? 500 : 0
    const at = `${addDays(now, 1 - age)}T09:30:00+04:00`
    return {
      id: `SIN-${pad(i + 2)}`, supplier, trn: tax === 'standard' ? `1009990000${pad(i + 2, 2)}003` : null, number, issued_on: addDays(now, -age),
      due_on: dueIn === null ? null : addDays(now, dueIn), net: aed * 100, tax_category: tax, tax_rate: rate, vat: vatAt(aed * 100, rate), file: null,
      created_by: ACCOUNTANT, created_at: at, refused: refused ? { reason: refused, by: ACCOUNTANT, at } : null,
    }
  })
  paid.supplier_invoice_id = 'SIN-0001'
  const { payee, reference, date, net, tax_category, tax_rate, vat, created_at } = paid
  return [
    {
      id: 'SIN-0001', supplier: payee, trn: '100999000001003', number: reference, issued_on: addDays(date, -5), due_on: addDays(date, 25), net, tax_category, tax_rate, vat,
      file: null, created_by: ACCOUNTANT, created_at, refused: null,
    },
    ...rows,
  ]
}

export function seedAccounting(now: string): Pick<OfficeTables, 'accounts' | 'journal' | 'officeExpenses' | 'supplierInvoices' | 'closedThrough' | 'periodEvents'> {
  const closed = monthsBack(now, 4).slice(0, 7)
  const officeExpenses = seedExpenses(now)
  return {
    accounts: chart(),
    journal: seedJournal(now),
    officeExpenses,
    supplierInvoices: seedBills(now, officeExpenses.findLast((e) => e.payee === 'Example Telecom')!),
    closedThrough: closed,
    periodEvents: [{ month: closed, action: 'closed', reason: null, by: PARTNER, at: `${addDays(monthsBack(now, 3), 11)}T15:00:00+04:00` }],
  }
}
