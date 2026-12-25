import { TRANSITIONS as DOCUMENT_TRANSITIONS } from '@/mocks/documents'
import { NEXT_LEVELS, TRANSITIONS as CASE_TRANSITIONS } from '@/mocks/litigation'
import { TRANSITIONS as MATTER_TRANSITIONS } from '@/mocks/matters'
import { modules } from './index'
import { actionMatrix, permissionMatrix, table } from './markdown'
import { rolesOf, type Schemas } from './openapi'

/** From, to, the operation that does it, and when. The roles come from the operation. */
type Step = [from: string, to: string, operation: string, when: string]

const find = (id: string) => {
  const operation = modules.flatMap((module) => module.operations).find((row) => row.id === id)
  if (!operation) throw new Error(`contract/handoff.ts names an unknown operation: ${id}`)
  return operation
}

function steps(rows: Step[]): string {
  return table(['From', 'To', 'Who', 'When', 'Request'], rows.map(([from, to, id, when]) => {
    if (id === '') return [from, to, 'the server', when, '–']
    const operation = find(id)
    const roles = rolesOf(operation)
    return [from, to, Array.isArray(roles) ? roles.join(', ') : roles === 'visitors' ? 'the person' : roles, when, `\`${operation.method.toUpperCase()} ${operation.path}\``]
  }))
}

/** The handwritten conditions must cover exactly the steps that the mock allows. */
function checked(name: string, allowed: Record<string, readonly string[]>, rows: Step[]): string {
  const expected = Object.entries(allowed).flatMap(([from, targets]) => targets.map((to) => `${from} > ${to}`)).toSorted()
  const written = rows.map(([from, to]) => `${from} > ${to}`).toSorted()
  if (JSON.stringify(expected) !== JSON.stringify(written)) {
    throw new Error(`The transitions of ${name} in contract/handoff.ts do not match the mock.\nMock: ${expected.join(', ')}\nHere: ${written.join(', ')}`)
  }
  return steps(rows)
}

const REVIEW = 'The details, the opponent of a dispute and the fee agreement are complete.'
const ACTIVATE = `${REVIEW} The latest conflict check is clear and covers the present names. The KYC of the client is approved and not expired.`
const CLOSE = 'All five points of the checklist are ticked, with a closing note of at least 10 characters.'
const CLOSE_CASE = 'With a note of at least 10 characters. The matter is not closed.'

export const handoffParts = (): Record<string, string> => ({
  'permission-matrix': permissionMatrix(),
  'action-matrix': actionMatrix(),
  'matter-transitions': checked('matters', MATTER_TRANSITIONS, [
    ['draft', 'conflict_review', 'changeMatterStatus', REVIEW],
    ['draft', 'active', 'changeMatterStatus', ACTIVATE],
    ['draft', 'closed', 'changeMatterStatus', CLOSE],
    ['conflict_review', 'draft', 'changeMatterStatus', 'Any time.'],
    ['conflict_review', 'active', 'changeMatterStatus', ACTIVATE],
    ['conflict_review', 'closed', 'changeMatterStatus', CLOSE],
    ['active', 'on_hold', 'changeMatterStatus', 'Any time.'],
    ['active', 'closed', 'changeMatterStatus', CLOSE],
    ['on_hold', 'active', 'changeMatterStatus', ACTIVATE],
    ['on_hold', 'closed', 'changeMatterStatus', CLOSE],
  ]),
  'case-transitions': `${checked('cases', CASE_TRANSITIONS, [
    ['preparing', 'filed', 'changeCaseStatus', 'An advocate with a licence that has not expired is assigned. Case number, year and filing date are given.'],
    ['preparing', 'closed', 'changeCaseStatus', CLOSE_CASE],
    ['filed', 'ongoing', 'changeCaseStatus', 'The matter is not closed. The outcome of a hearing also does this.'],
    ['filed', 'closed', 'changeCaseStatus', CLOSE_CASE],
    ['ongoing', 'reserved', 'changeCaseStatus', 'The matter is not closed. The outcome of a hearing also does this, also from `filed`.'],
    ['ongoing', 'closed', 'changeCaseStatus', CLOSE_CASE],
    ['reserved', 'ongoing', 'changeCaseStatus', 'The matter is not closed. The outcome of a hearing also does this.'],
    ['reserved', 'closed', 'changeCaseStatus', CLOSE_CASE],
    ['judged', 'closed', 'changeCaseStatus', CLOSE_CASE],
  ])}\n\nOnly a recorded judgment leads to \`judged\`:\n\n${steps([
    ['filed, ongoing or reserved', 'judged', 'recordJudgment', 'The level is not an execution and has no judgment yet.'],
  ])}\n\nA judged level can be followed by another one, which starts as \`preparing\`:\n\n${table(['Level', 'Can be followed by'],
    Object.entries(NEXT_LEVELS).map(([level, next]) => [level, next.join(', ') || 'none']))}`,
  'document-transitions': checked('documents', DOCUMENT_TRANSITIONS, [
    ['draft', 'in_review', 'changeDocumentStatus', 'The document is not archived and its matter is not closed.'],
    ['in_review', 'draft', 'changeDocumentStatus', 'As above. A new or restored version also does this.'],
    ['in_review', 'approved', 'changeDocumentStatus', 'As above.'],
    ['approved', 'draft', 'changeDocumentStatus', 'As above. A new or restored version also does this.'],
    ['approved', 'signed', 'changeDocumentStatus', 'As above. A signed document is final.'],
  ]),
  'invoice-transitions': steps([
    ['–', 'draft', 'createInvoice', 'At least one line. Every item is still free to bill.'],
    ['–', 'draft', 'convertQuotation', 'The quotation is accepted.'],
    ['draft', 'issued', 'issueInvoice', 'All time on it is approved and not billed. The invoice is locked from here on.'],
    ['draft', 'cancelled', 'cancelInvoice', 'With a reason. The number stays on record.'],
    ['issued, partially_paid or overdue', 'partially_paid or paid', 'recordInvoicePayment', 'At most the balance. The new status follows from the balance.'],
    ['issued, partially_paid or overdue', 'partially_paid or paid', 'approveFundMovement', 'An approved transfer from client funds. Undoing it goes the other way.'],
    ['any issued state', 'credited or paid', 'createCreditNote', 'When nothing is left to pay: `credited` if nothing was paid, otherwise `paid`.'],
    ['issued or partially_paid', 'overdue', '', 'The day after the due date, while there is a balance.'],
  ]),
  'e-invoice-transitions': steps([
    ['–', 'not_sent', 'issueInvoice', 'The start date has come, and the client is a company or a person in business.'],
    ['–', 'not_required', 'issueInvoice', 'The client is a private person, or the start date has not come. This never changes afterwards.'],
    ['–', 'not_sent or not_required', 'createCreditNote', 'It follows its invoice.'],
    ['not_sent or rejected', 'pending', 'recordEInvoiceSent', 'No detail of the two sides is missing. For a credit note, the e-invoice of its invoice is accepted.'],
    ['pending', 'accepted or rejected', 'recordEInvoiceAnswer', 'With the day of the answer. A rejection has a reason.'],
    ['accepted or rejected', 'rejected or accepted', 'recordEInvoiceAnswer', 'To correct a mistake, until a credit note for the invoice has been sent.'],
  ]),
  'quotation-transitions': steps([
    ['–', 'draft', 'createQuotation', 'At least one line.'],
    ['draft', 'sent', 'sendQuotation', 'Still valid.'],
    ['sent', 'accepted or declined', 'decideQuotation', 'Still valid. The answer of the client.'],
    ['accepted', 'converted', 'convertQuotation', 'Once. Makes a draft invoice.'],
    ['draft or sent', 'expired', '', 'The day after `valid_until`. An expired draft can get a new date.'],
  ]),
  'time-transitions': steps([
    ['–', 'draft', 'createTimeEntry', 'The matter is active or on hold.'],
    ['–', 'draft', 'stopTimer', 'A timer is running.'],
    ['draft or rejected', 'submitted', 'submitTime', 'One’s own entry, with a description.'],
    ['submitted', 'approved', 'approveTime', 'Never one’s own entry.'],
    ['submitted', 'rejected', 'rejectTime', 'Never one’s own entry. With a reason.'],
    ['rejected', 'draft', 'updateTimeEntry', 'One’s own entry.'],
    ['approved', 'billed', 'issueInvoice', 'The entry is on the invoice.'],
  ]),
  'deadline-transitions': steps([
    ['–', 'open, unverified', 'createDeadline', 'The case is not closed.'],
    ['–', 'open, unverified', 'reviewJudgmentDeadlines', 'Suggested after a judgment and chosen by a person.'],
    ['open, unverified', 'open, verified', 'verifyDeadline', 'By a lawyer.'],
    ['open, verified', 'open, unverified', 'changeDeadlineDates', 'Any change of a date, with a reason.'],
    ['open', 'completed', 'completeDeadline', 'With a note or proof. Verified or not. Final.'],
  ]),
  'fund-transitions': steps([
    ['–', 'posted', 'requestFundMovement', 'A deposit.'],
    ['–', 'pending', 'requestFundMovement', 'A disbursement, refund or transfer that the balance covers.'],
    ['–', 'pending', 'reverseFundMovement', 'A reversal of a posted movement that has none.'],
    ['pending', 'posted', 'approveFundMovement', 'Never by the person who asked for it. Every rule is checked again.'],
    ['pending', 'rejected', 'rejectFundMovement', 'Never by the person who asked for it. With a reason.'],
  ]),
  'kyc-transitions': steps([
    ['pending, rejected, approved or expired', 'approved', 'decideClientKyc', 'No blocker: documents complete and valid, risk rated, screening clear.'],
    ['any', 'rejected', 'decideClientKyc', 'With a reason.'],
    ['approved', 'pending', 'updateClient', 'The name or the identity details changed.'],
    ['approved', 'pending', 'saveClientKyc', 'The risk or PEP flag changed, or something required is missing.'],
    ['approved', 'expired', '', 'The day after a required document expires.'],
  ]),
  'conflict-transitions': steps([
    ['–', 'open', 'runConflictCheck', 'The result and its matches are a snapshot.'],
    ['open', 'clear or conflict', 'decideConflictCheck', 'The user may see every matter in the matches.'],
    ['open', 'partner_review', 'decideConflictCheck', 'Always possible.'],
    ['partner_review', 'clear or conflict', 'decideConflictCheck', 'Also needs `conflicts.approve`.'],
  ]),
  'journal-transitions': steps([
    ['–', 'draft', 'createJournalEntry', 'At least two lines, on active accounts that are no control accounts. A day in an open month, not in the future.'],
    ['draft', 'posted', 'postJournalEntry', 'Debits equal credits. Every rule of the draft is checked again. The entry is locked from here on.'],
    ['draft', 'deleted', 'removeJournalEntry', 'Any time.'],
    ['posted', 'reversed', 'reverseJournalEntry', 'Once, with a reason, and never a reversal itself. It makes a second entry that is posted at once.'],
  ]),
  'expense-transitions': steps([
    ['–', 'recorded', 'createOfficeExpense', 'A day in an open month, not in the future. It is in the books at once.'],
    ['recorded', 'reversed', 'reverseOfficeExpense', 'Once, with a reason. The reversal is dated today.'],
  ]),
  'supplier-invoice-transitions': steps([
    ['–', 'open', 'createSupplierInvoice', 'The supplier has no other invoice with this number that was not refused.'],
    ['open', 'paid', 'paySupplierInvoice', 'A day in an open month, not in the future and not before the invoice. It makes an office expense.'],
    ['open', 'refused', 'refuseSupplierInvoice', 'With a reason. Final.'],
    ['paid', 'open', 'reverseOfficeExpense', 'The office expense that paid it is reversed.'],
  ]),
  'month-transitions': steps([
    ['open', 'closed', 'closeAccountingMonth', 'It has ended and follows the last closed month. It has no draft entries, and its payroll is approved if there is one.'],
    ['closed', 'open', 'reopenAccountingMonth', 'Only the last closed month, with a reason.'],
  ]),
  'leave-transitions': steps([
    ['–', 'pending', 'requestMyLeave', 'Within the employment and one calendar year, with no other leave on these days, and with enough days left.'],
    ['–', 'pending', 'requestEmployeeLeave', 'The same, in the name of an employee.'],
    ['pending', 'approved', 'decideLeave', 'Never one’s own leave, or a request one made for somebody else. Enough days are still left.'],
    ['pending', 'rejected', 'decideLeave', 'Never one’s own leave, or a request one made for somebody else. With a reason.'],
    ['pending or approved', 'withdrawn', 'withdrawLeave', 'One’s own leave, or a request one made for somebody else. Approved leave only until the day before it begins.'],
  ]),
  'payroll-transitions': steps([
    ['–', 'draft', 'createPayroll', 'One for each month. Not for a month to come or a closed one, and somebody has a salary in it.'],
    ['draft', 'submitted', 'submitPayroll', 'The amounts are fixed.'],
    ['submitted', 'draft', 'returnPayroll', 'Never by somebody who prepared it. With a reason. The amounts follow the salaries again.'],
    ['submitted', 'approved', 'approvePayroll', 'Never by somebody who prepared it. The month is open. The payroll is locked from here on.'],
    ['approved', 'paid', 'payPayroll', 'With a reference and the day of the payment, from the approval to today and in an open month.'],
  ]),
  'account-transitions': steps([
    ['–', 'invited', 'inviteUser', 'The email is not used by another account.'],
    ['invited', 'active', 'verifyTwoFactor', 'When the person signs in for the first time.'],
    ['active or invited', 'disabled', 'deactivateUser', 'Never oneself, and never the last active administrator.'],
    ['disabled', 'active or invited', 'activateUser', 'Back to what it was before.'],
  ]),
  'template-transitions': steps([
    ['–', 'in use', 'createSettingsTemplate', 'Only known fields stand between double braces.'],
    ['in use', 'retired', 'changeTemplateStatus', 'Any time. Documents that were made from it stay as they are.'],
    ['retired', 'in use', 'changeTemplateStatus', 'Any time.'],
  ]),
  'rate-transitions': steps([
    ['–', 'planned', 'addTaxRate', 'It starts tomorrow or later. Not for a category that is zero by what it means.'],
    ['planned', 'deleted', 'removeTaxRate', 'Until the day before it starts.'],
    ['planned', 'current', '', 'On its first day.'],
    ['current', 'past', '', 'On the first day of the next rate. It stays on record.'],
  ]),
})

/** Every list of fixed values in the contract, from the same schemas as openapi.yaml. */
export const enumTable = (schemas: Schemas) =>
  table(['Enum', 'Values'], Object.entries(schemas)
    .filter(([name, schema]) => Array.isArray(schema.enum) && name !== 'Permission')
    .toSorted(([a], [b]) => a.localeCompare(b))
    .map(([name, schema]) => [name, (schema.enum as unknown[]).map((value) => `\`${String(value)}\``).join(', ')]))
