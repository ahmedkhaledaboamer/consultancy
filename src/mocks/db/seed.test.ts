import { expect, it } from 'vitest'
import { caseNumber, currentLevel } from '../litigation'
import { activationOf } from '../matters'
import { db } from '.'
import { today } from './clock'
import { fundBalance, movementsOf } from '../funds'
import { toMoney } from './money'

const ids = (rows: { id: string }[]) => new Set(rows.map((row) => row.id))

it('has the agreed number of records', () => {
  expect(db.clients).toHaveLength(25)
  expect(db.matters).toHaveLength(40)
  expect(db.cases).toHaveLength(15)
  expect(db.invoices).toHaveLength(30)
  expect(db.tasks).toHaveLength(60)
})

it('links every record to one that exists', () => {
  const matters = ids(db.matters)
  for (const row of [...db.cases, ...db.deadlines, ...db.invoices, ...db.timeEntries, ...db.tasks, ...db.expenses, ...db.quotations, ...db.fundMovements]) {
    expect(matters.has(row.matter_id), row.id).toBe(true)
  }
  for (const row of db.matters) {
    expect(ids(db.clients).has(row.client_id), row.id).toBe(true)
    expect(ids(db.users).has(row.lawyer_id), row.id).toBe(true)
  }
  for (const row of [...db.parties, ...db.conflictChecks.filter((check) => check.matter_id)]) {
    expect(matters.has(row.matter_id!), row.id).toBe(true)
  }
  for (const row of db.hearings) expect(ids(db.cases).has(row.case_id), row.id).toBe(true)
})

it('starts with active matters that meet the rules for being active', () => {
  for (const matter of db.matters.filter((m) => m.status === 'active')) {
    expect(activationOf(matter).filter((requirement) => !requirement.met), matter.id).toEqual([])
  }
})

it('shows each litigation matter with the number and stage of its case', () => {
  for (const row of db.cases) {
    const matter = db.matters.find((m) => m.id === row.matter_id)!
    if (matter.type !== 'litigation') continue
    const level = currentLevel(row)
    // An appeal that is still being prepared has no number yet.
    expect(matter.details.case_number, matter.id).toBe(caseNumber(level) ?? undefined)
    expect(matter.details.stage, matter.id).toBe(level.level)
    expect(matter.details.court, matter.id).toBe(level.court_id)
  }
})

it('keeps invoices and payments plausible', () => {
  for (const invoice of db.invoices) {
    const matter = db.matters.find((m) => m.id === invoice.matter_id)!
    expect(invoice.issued_on >= matter.opened_on, `${invoice.id} is older than its matter`).toBe(true)
    expect(Number.isInteger(invoice.total)).toBe(true)
    for (const payment of invoice.payments) {
      expect(payment.paid_on <= today(), invoice.id).toBe(true)
      expect(Number.isInteger(payment.amount)).toBe(true)
    }
  }
})

it('adds invoices up from their lines, with VAT', () => {
  for (const { id, lines, net, vat, total } of [...db.invoices, ...db.creditNotes, ...db.quotations]) {
    expect(lines.reduce((all, line) => all + line.net, 0), id).toBe(net)
    expect(lines.reduce((all, line) => all + line.vat, 0), id).toBe(vat)
    expect(net + vat, id).toBe(total)
  }
})

it('bills every time entry, expense and agreed fee at most once', () => {
  const lines = db.invoices.flatMap((i) => i.lines.map((line) => ({ ...line, invoice: i })))
  const sources = lines.filter((line) => line.source_id && line.kind !== 'fixed').map((line) => `${line.kind} ${line.source_id}`)
  expect(new Set(sources).size).toBe(sources.length)
  for (const line of lines.filter((l) => l.kind === 'time')) {
    const entry = db.timeEntries.find((e) => e.id === line.source_id)!
    expect(entry, line.source_id!).toMatchObject({ status: 'billed', matter_id: line.invoice.matter_id })
    expect(entry.worked_on <= line.invoice.issued_on, entry.id).toBe(true)
  }
  expect(db.timeEntries.filter((e) => e.status === 'billed')).toHaveLength(lines.filter((l) => l.kind === 'time').length)
})

it('holds client money that is the sum of its movements and never negative', () => {
  for (const { client_id, matter_id } of db.fundMovements) {
    const posted = movementsOf(client_id, matter_id).filter((m) => m.status === 'posted')
    posted.forEach((_, i) => expect(fundBalance(posted.slice(0, i + 1)), matter_id).toBeGreaterThanOrEqual(0))
    expect(db.matters.find((m) => m.id === matter_id)!.client_id).toBe(client_id)
  }
  for (const movement of db.fundMovements.filter((m) => m.status === 'posted' && m.direction === 'out')) {
    expect(movement.decided_by, movement.id).not.toBe(movement.requested_by)
  }
})

it('matches every transfer from client funds with a payment', () => {
  const transfers = db.fundMovements.filter((m) => m.type === 'transfer' && m.status === 'posted').map((m) => [m.id, m.invoice_id, m.amount])
  const payments = db.invoices.flatMap((i) => i.payments.filter((p) => p.method === 'client_funds').map((p) => [p.movement_id, i.id, p.amount]))
  expect(transfers.length).toBeGreaterThan(0)
  expect(payments).toEqual(transfers)
})

it('files documents with the client of their matter', () => {
  for (const document of db.documents) {
    expect(db.matters.find((m) => m.id === document.matter_id)!.client_id, document.id).toBe(document.client_id)
    expect(document.versions.at(-1)!.at.slice(0, 10) <= today(), document.id).toBe(true)
  }
  for (const task of db.tasks) {
    for (const id of task.document_ids) expect(db.documents.find((d) => d.id === id)!.matter_id).toBe(task.matter_id)
  }
})

it('writes money as exact decimal strings', () => {
  expect([toMoney(5), toMoney(123456), toMoney(-250)]).toEqual(['0.05', '1234.56', '-2.50'])
})
