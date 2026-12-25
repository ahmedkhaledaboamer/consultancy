import type {
  BalanceSheet, ProfitLoss, Reconciliation, ReportData, ReportLine, ReportName, TrialBalance, VatRow, VatSummary,
} from '@/features/accounting/types'
import type { AccountType } from '@/features/accounting/types'
import { billedBetween, invoiceBalance, isIssued, owedToClient } from './billing'
import { db } from './db'
import { nowIso, today } from './db/clock'
import { sum, toMoney } from './db/money'
import { ACCOUNT, accountId } from './db/seed-accounting'
import type { DbAccount } from './db/types-office'
import { fundBalance } from './funds'
import { accountRef, inTreeOrder, movements, onNormalSide, postedEntries } from './ledger'
import { toFirm } from './parties'

const base = (from: string, to: string) => ({ from, to, firm: toFirm(db.firm), prepared_at: nowIso() })
const accounts = () => inTreeOrder().map((row) => row.account).filter((a) => !a.group)

/** The accounts of one type with something on them, on their normal side. */
function linesOf(type: AccountType, from: string, to: string, test: (account: DbAccount) => boolean = () => true) {
  const totals = movements(postedEntries(), from, to)
  const rows = accounts()
    .filter((a) => a.type === type && test(a) && totals.has(a.id))
    .map((a) => ({ id: a.id, fils: onNormalSide(type, totals.get(a.id)!.debit, totals.get(a.id)!.credit) }))
    .filter((row) => row.fils !== 0)
  return { total: sum(rows.map((row) => row.fils)), lines: rows.map((row): ReportLine => ({ account: accountRef(row.id), amount: toMoney(row.fils) })) }
}

const profitOf = (from: string, to: string) => linesOf('revenue', from, to).total - linesOf('expense', from, to).total

function trialBalance(from: string, to: string): TrialBalance {
  const entries = postedEntries()
  const before = movements(entries.filter((e) => e.date < from))
  const within = movements(entries, from, to)
  const side = (net: number) => (net < 0 ? 'credit' as const : 'debit' as const)
  const rows = accounts().filter((a) => before.has(a.id) || within.has(a.id)).map((a) => {
    const start = before.get(a.id) ?? { debit: 0, credit: 0 }
    const { debit, credit } = within.get(a.id) ?? { debit: 0, credit: 0 }
    const opening = start.debit - start.credit
    return { a, opening, debit, credit, closing: opening + debit - credit }
  })
  const debits = sum(rows.map((r) => Math.max(0, r.closing)))
  const credits = sum(rows.map((r) => Math.max(0, -r.closing)))
  return {
    ...base(from, to),
    rows: rows.map(({ a, opening, debit, credit, closing }) => ({
      account: accountRef(a.id), type: a.type, client_money: a.client_money, opening: toMoney(Math.abs(opening)), opening_side: side(opening),
      debit: toMoney(debit), credit: toMoney(credit), closing: toMoney(Math.abs(closing)), closing_side: side(closing),
    })),
    total_debit: toMoney(debits),
    total_credit: toMoney(credits),
    movement_debit: toMoney(sum(rows.map((r) => r.debit))),
    movement_credit: toMoney(sum(rows.map((r) => r.credit))),
    balanced: debits === credits,
  }
}

function profitLoss(from: string, to: string): ProfitLoss {
  const revenue = linesOf('revenue', from, to)
  const expenses = linesOf('expense', from, to)
  return {
    ...base(from, to), revenue: revenue.lines, total_revenue: toMoney(revenue.total), expenses: expenses.lines, total_expenses: toMoney(expenses.total),
    profit: toMoney(revenue.total - expenses.total),
  }
}

function balanceSheet(from: string, to: string): BalanceSheet {
  const own = (type: AccountType) => linesOf(type, '0000', to, (a) => !a.client_money)
  const held = (type: AccountType) => linesOf(type, '0000', to, (a) => a.client_money)
  const [assets, liabilities, equity, bank, owed] = [own('asset'), own('liability'), own('equity'), held('asset'), held('liability')]
  const year = `${to.slice(0, 4)}-01-01`
  const yearProfit = profitOf(year, to)
  const earlierProfit = profitOf('0000', to) - yearProfit
  const totalEquity = equity.total + earlierProfit + yearProfit
  return {
    ...base(from, to),
    assets: assets.lines, total_assets: toMoney(assets.total),
    liabilities: liabilities.lines, total_liabilities: toMoney(liabilities.total),
    equity: equity.lines, earlier_profit: toMoney(earlierProfit), year_profit: toMoney(yearProfit), total_equity: toMoney(totalEquity),
    total_liabilities_equity: toMoney(liabilities.total + totalEquity),
    client_money: { bank: bank.lines, owed: owed.lines, total_bank: toMoney(bank.total), total_owed: toMoney(owed.total), matches: bank.total === owed.total },
    balanced: assets.total === liabilities.total + totalEquity,
  }
}

interface Taxed { category: string; rate: number; net: number; vat: number }

function vatRows(items: Taxed[]): VatRow[] {
  const keys = [...new Set(items.map((i) => `${i.category} ${i.rate}`))].toSorted()
  return keys.map((key) => {
    const own = items.filter((i) => `${i.category} ${i.rate}` === key)
    const { category, rate } = own[0]!
    return {
      category, name: db.taxCategories.find((c) => c.code === category)!.name, rate: toMoney(rate),
      net: toMoney(sum(own.map((i) => i.net))), vat: toMoney(sum(own.map((i) => i.vat))),
    }
  })
}

function vatSummary(from: string, to: string): VatSummary {
  const within = (date: string) => date >= from && date <= to
  const taxed = (line: { tax_category: string; tax_rate: number; net: number; vat: number }, sign: 1 | -1): Taxed =>
    ({ category: line.tax_category, rate: line.tax_rate, net: sign * line.net, vat: sign * line.vat })
  const output = [
    ...db.invoices.filter((i) => isIssued(i) && within(i.issued_on)).flatMap((i) => i.lines.map((l) => taxed(l, 1))),
    ...db.creditNotes.filter((n) => within(n.issued_on)).flatMap((n) => n.lines.map((l) => taxed(l, -1))),
  ]
  const input = db.officeExpenses.flatMap((e) => [
    ...(within(e.date) ? [taxed(e, 1)] : []), ...(e.reversed && within(e.reversed.date) ? [taxed(e, -1)] : []),
  ])
  const total = (items: Taxed[], key: 'net' | 'vat') => sum(items.map((i) => i[key]))
  return {
    ...base(from, to),
    output: vatRows(output), output_net: toMoney(total(output, 'net')), output_vat: toMoney(total(output, 'vat')),
    input: vatRows(input), input_net: toMoney(total(input, 'net')), input_vat: toMoney(total(input, 'vat')),
    net_vat: toMoney(total(output, 'vat') - total(input, 'vat')),
  }
}

/** Compares the books with the modules they come from, each worked out in its own way. Always as of now. */
function reconciliation(): Reconciliation {
  const entries = postedEntries()
  const totals = movements(entries)
  const net = (code: string) => {
    const row = totals.get(accountId(code))
    return row ? row.debit - row.credit : 0
  }
  const issued = db.invoices.filter(isIssued)
  const held = fundBalance(db.fundMovements)
  const all = [...totals.values()]
  const figures: [Reconciliation['checks'][number]['key'], number, number][] = [
    ['receivable', net(ACCOUNT.receivable), sum(issued.map((i) => invoiceBalance(i) - owedToClient(i)))],
    ['client_owed', -net(ACCOUNT.clientOwed), held],
    ['client_bank', net(ACCOUNT.clientBank), held],
    ['revenue', -net(ACCOUNT.fees) - net(ACCOUNT.recharged), billedBetween('0000', '9999')],
    ['output_vat', -net(ACCOUNT.outputVat), sum(issued.map((i) => i.vat)) - sum(db.creditNotes.map((n) => n.vat))],
    ['input_vat', net(ACCOUNT.inputVat), sum(db.officeExpenses.filter((e) => !e.reversed).map((e) => e.vat))],
    ['balanced', sum(all.map((row) => row.debit)), sum(all.map((row) => row.credit))],
  ]
  return {
    ...base(entries[0]?.date ?? today(), today()),
    checks: figures.map(([key, ledger, module]) => ({
      key, ledger: toMoney(ledger), module: toMoney(module), difference: toMoney(ledger - module), matches: ledger === module,
    })),
  }
}

export const reports: { [K in ReportName]: (from: string, to: string) => ReportData[K] } = {
  'trial-balance': trialBalance, 'profit-loss': profitLoss, 'balance-sheet': balanceSheet, vat: vatSummary, reconciliation,
}
