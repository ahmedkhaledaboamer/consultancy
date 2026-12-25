import type { AccountType, EntrySource, EntryStatus } from '@/features/accounting/types'
import type { LocalizedText } from '@/lib/types'
import { isIssued } from './billing'
import { db } from './db'
import { sum } from './db/money'
import { ACCOUNT, accountId } from './db/seed-accounting'
import type { DbAccount, DbJournalEntry, DbJournalLine, DbPayroll } from './db/types-office'
import type { DbLine } from './db/types-work'
import { lastDay } from './periods'

// The general ledger. The entries of invoices, payments, credit notes, client money, costs and payroll are
// worked out from those records each time and never stored, so the books cannot drift away from them.
// Descriptions name documents only: a client or a matter could be confidential.

export interface LedgerEntry {
  id: string
  date: string
  description: LocalizedText
  reference: string
  source: EntrySource
  status: EntryStatus
  lines: DbJournalLine[]
  url: string | null
  reverses: string | null
  reversed_by: string | null
  /** Set for entries typed by a person. */
  manual: DbJournalEntry | null
}

const NONE: LocalizedText = { en: '', ar: '' }

/** One side with a positive amount, the other side with a negative one, without lines of nothing. */
const move = (code: string, amount: number): DbJournalLine[] =>
  amount === 0 ? [] : [{ account_id: accountId(code), debit: Math.max(0, amount), credit: Math.max(0, -amount), note: NONE }]
const swapped = (lines: DbJournalLine[]) => lines.map((l) => ({ ...l, debit: l.credit, credit: l.debit }))

type Automatic = Pick<LedgerEntry, 'date' | 'description' | 'source' | 'lines' | 'url'> & { document: string; reference?: string } & Partial<LedgerEntry>
const automatic = ({ document, reference, ...entry }: Automatic): LedgerEntry => ({
  status: 'posted', reverses: null, reversed_by: null, manual: null, id: `AJ-${document}`, reference: reference ?? document, ...entry,
})

/** Income of an invoice or credit note, split into fees and recharged costs. */
function income(lines: DbLine[], isExpense: (line: DbLine) => boolean): [fees: number, recharged: number] {
  const total = (expense: boolean) => sum(lines.filter((l) => isExpense(l) === expense).map((l) => l.net))
  return [total(false), total(true)]
}

function billingEntries(): LedgerEntry[] {
  return db.invoices.filter(isIssued).flatMap((invoice) => {
    const url = `/billing/invoices/${invoice.id}`
    const [fees, recharged] = income(invoice.lines, (l) => l.kind === 'expense')
    return [
      automatic({
        document: invoice.id, date: invoice.issued_on, source: 'invoice', url,
        description: { en: `Invoice ${invoice.id}`, ar: `الفاتورة ${invoice.id}` },
        lines: [...move(ACCOUNT.receivable, invoice.total), ...move(ACCOUNT.fees, -fees), ...move(ACCOUNT.recharged, -recharged), ...move(ACCOUNT.outputVat, -invoice.vat)],
      }),
      ...invoice.payments.map((payment) => automatic({
        document: payment.id, date: payment.paid_on, source: 'payment', url,
        description: payment.amount < 0
          ? { en: `Payment of ${invoice.id} taken back`, ar: `عكس سداد الفاتورة ${invoice.id}` }
          : { en: `Payment of ${invoice.id}`, ar: `سداد الفاتورة ${invoice.id}` },
        lines: [...move(payment.method === 'cash' ? ACCOUNT.petty : ACCOUNT.bank, payment.amount), ...move(ACCOUNT.receivable, -payment.amount)],
      })),
      ...db.creditNotes.filter((note) => note.invoice_id === invoice.id).map((note) => {
        // A line of a credit note points at the line of the invoice it corrects.
        const [less, lessRecharged] = income(note.lines, (l) => invoice.lines.find((own) => own.id === l.source_id)?.kind === 'expense')
        return automatic({
          document: note.id, date: note.issued_on, source: 'credit_note', url: `/billing/credit-notes/${note.id}`,
          description: { en: `Credit note ${note.id} for ${invoice.id}`, ar: `الإشعار الدائن ${note.id} للفاتورة ${invoice.id}` },
          lines: [...move(ACCOUNT.fees, less), ...move(ACCOUNT.recharged, lessRecharged), ...move(ACCOUNT.outputVat, note.vat), ...move(ACCOUNT.receivable, -note.total)],
        })
      }),
    ]
  })
}

/** Client money touches its own bank account and what is owed to clients. Never income, never the firm's bank. */
const fundEntries = () =>
  db.fundMovements.filter((m) => m.status === 'posted').map((m) => {
    const amount = m.direction === 'in' ? m.amount : -m.amount
    return automatic({
      document: m.id, date: m.date, source: 'client_funds', url: `/client-funds?tab=movements&search=${m.id}`,
      description: { en: `Client money ${m.id}`, ar: `حركة أموال عملاء ${m.id}` },
      lines: [...move(ACCOUNT.clientBank, amount), ...move(ACCOUNT.clientOwed, -amount)],
    })
  })

const clientExpenseEntries = () =>
  db.expenses.map((e) => automatic({
    document: e.id, date: e.spent_on, source: 'client_expense', url: `/billing?tab=expenses&search=${e.id}`,
    description: { en: `Cost paid for a client, ${e.id}`, ar: `مصروف مدفوع لصالح عميل، ${e.id}` },
    lines: [...move(ACCOUNT.clientCosts, e.amount), ...move(ACCOUNT.bank, -e.amount)],
  }))

const advocateEntries = () =>
  db.agreements.flatMap((agreement) => agreement.payments.map((p) => automatic({
    document: p.id, date: p.paid_on, source: 'advocate_payment', url: `/advocates/${agreement.advocate_id}`,
    description: { en: `Fee of an external advocate, ${p.id}`, ar: `أتعاب محامٍ خارجي، ${p.id}` },
    lines: [...move(ACCOUNT.advocates, p.amount), ...move(p.method === 'cash' ? ACCOUNT.petty : ACCOUNT.bank, -p.amount)],
  })))

const officeExpenseEntries = () =>
  db.officeExpenses.flatMap((e) => {
    const line = (account_id: string, amount: number): DbJournalLine => ({ account_id, debit: Math.max(0, amount), credit: Math.max(0, -amount), note: NONE })
    const lines = [line(e.account_id, e.net), ...move(ACCOUNT.inputVat, e.vat), line(e.paid_from, -e.net - e.vat)]
    const url = `/accounting?tab=expenses&search=${e.id}`
    const entry = automatic({
      document: e.id, date: e.date, source: 'office_expense', url, reference: e.reference || e.id, lines,
      description: { en: `${e.description.en}, ${e.payee}`, ar: `${e.description.ar}، ${e.payee}` },
    })
    if (!e.reversed) return [entry]
    const reversal = automatic({
      document: `${e.id}-R`, date: e.reversed.date, source: 'office_expense', url, reference: e.id, lines: swapped(lines), reverses: entry.id,
      description: { en: `Reversal: ${entry.description.en}`, ar: `عكس: ${entry.description.ar}` },
    })
    return [{ ...entry, status: 'reversed' as const, reversed_by: reversal.id }, reversal]
  })

const earlier = (a: string, b: string) => (a < b ? a : b)

/** Salaries belong to their month, also when a payroll is approved later. */
export const payrollDate = (month: string, approvedOn: string) => earlier(approvedOn, lastDay(month))
export const payrollNet = (p: DbPayroll) =>
  sum(p.lines.map((l) => l.basic + l.housing + l.transport + l.other + l.addition - l.deduction))

const payrollEntries = () =>
  db.payrolls.filter((p) => p.approved).flatMap((p) => {
    const net = payrollNet(p)
    const url = `/hr/payroll/${p.id}`
    return [
      automatic({
        document: p.id, date: payrollDate(p.month, p.approved!.at.slice(0, 10)), source: 'payroll', url,
        description: { en: `Salaries of ${p.month}`, ar: `رواتب ${p.month}` },
        lines: [...move(ACCOUNT.salaries, net), ...move(ACCOUNT.salariesPayable, -net)],
      }),
      ...(p.paid
        ? [automatic({
            document: `${p.id}-P`, date: p.paid.on, source: 'payroll', url, reference: p.paid.reference,
            description: { en: `Salaries of ${p.month} paid`, ar: `صرف رواتب ${p.month}` },
            lines: [...move(ACCOUNT.salariesPayable, net), ...move(ACCOUNT.bank, -net)],
          })]
        : []),
    ]
  })

const manualEntries = () =>
  db.journal.map((entry): LedgerEntry => {
    const reversal = db.journal.find((other) => other.reverses === entry.id)
    return {
      id: entry.id, date: entry.date, description: entry.description, reference: entry.reference, source: 'manual', lines: entry.lines, url: null,
      status: reversal ? 'reversed' : entry.status, reverses: entry.reverses, reversed_by: reversal?.id ?? null, manual: entry,
    }
  })

/** Every entry, drafts included, in the order of the books. */
export const allEntries = (): LedgerEntry[] =>
  [
    ...manualEntries(), ...billingEntries(), ...fundEntries(), ...clientExpenseEntries(), ...advocateEntries(), ...officeExpenseEntries(),
    ...payrollEntries(),
  ].toSorted((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))

export const postedEntries = () => allEntries().filter((entry) => entry.status !== 'draft')

export const totalOf = (lines: DbJournalLine[], side: 'debit' | 'credit') => sum(lines.map((l) => l[side]))

/** Debit less credit for each account, over some days. Both ends count. */
export function movements(entries: LedgerEntry[], from = '0000', to = '9999'): Map<string, { debit: number; credit: number }> {
  const totals = new Map<string, { debit: number; credit: number }>()
  for (const entry of entries) {
    if (entry.date < from || entry.date > to) continue
    for (const line of entry.lines) {
      const row = totals.get(line.account_id) ?? { debit: 0, credit: 0 }
      totals.set(line.account_id, { debit: row.debit + line.debit, credit: row.credit + line.credit })
    }
  }
  return totals
}

const isDebitSide = (type: AccountType) => type === 'asset' || type === 'expense'
/** A balance as people read it: positive on the normal side of the account. */
export const onNormalSide = (type: AccountType, debit: number, credit: number) => (isDebitSide(type) ? debit - credit : credit - debit)

export const findAccount = (id: unknown) => db.accounts.find((a) => a.id === id)
export const accountRef = (id: string) => {
  const { code, name } = findAccount(id)!
  return { id, code, name }
}

export const childrenOf = (id: string | null): DbAccount[] =>
  db.accounts.filter((a) => a.parent_id === id).toSorted((a, b) => a.code.localeCompare(b.code))
/** The chart from top to bottom, every heading before what is below it. */
export const inTreeOrder = (parent: string | null = null, depth = 0): { account: DbAccount; depth: number }[] =>
  childrenOf(parent).flatMap((account) => [{ account, depth }, ...inTreeOrder(account.id, depth + 1)])
