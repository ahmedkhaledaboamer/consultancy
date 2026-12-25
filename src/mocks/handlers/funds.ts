import { http, HttpResponse } from 'msw'
import { MOVEMENT_STATUSES, REQUEST_TYPES, type FundsStatement, type FundsSummary } from '@/features/funds/types'
import type { LocalizedText } from '@/lib/types'
import { canSeeMatter, matterRef, typed } from '../access'
import { addPayment, clientOfMatter, findMatter, invoiceBalance, isIssued, logInvoice, toInvoiceItem } from '../billing'
import { db, persist } from '../db'
import { nowIso, today } from '../db/clock'
import { parseHundredths, sum, toMoney } from '../db/money'
import type { DbUser } from '../db/types'
import type { DbFundMovement } from '../db/types-work'
import { fundBalance, inOrder, movementsOf, OWN_REQUEST, pendingOut, toFundBalance, toMovement } from '../funds'
import { fail, forbidden, guarded, INVALID, invalid, isOneOf, notFound, paginate, readBody, REQUIRED, text, translate, url } from '../http'
import { financial } from '../idempotency'
import { nextId } from '../ids'
import { notify } from '../notify'
import { toFirm, toParty } from '../parties'
import { CLOSED_PERIOD, isClosed } from '../periods'
import { normalize } from '../text'
import { reasonError } from './clients'

type Errors = Record<string, LocalizedText>
const DATE = /^\d{4}-\d{2}-\d{2}$/
const withCommas = (fils: number) => toMoney(fils).replace(/\B(?=(\d{3})+(?!\d))/g, ',')

const tooLittle = (available: number): LocalizedText => ({
  en: `This would make the balance negative. AED ${withCommas(available)} is available for this matter, after movements that wait for approval.`,
  ar: `ستجعل هذه الحركة الرصيد سالبًا. المتاح لهذا الملف ${withCommas(available)} درهم بعد الحركات التي تنتظر الاعتماد.`,
})

/** The rules for paying one invoice out of client money. Checked on request and again on approval. */
function transferError(clientId: string, matterId: string, invoiceId: string, amount: number): Errors | null {
  const invoice = db.invoices.find((i) => i.id === invoiceId)
  if (!invoice || !isIssued(invoice)) {
    return { invoice_id: { en: 'Enter the number of an issued invoice.', ar: 'أدخل رقم فاتورة صادرة.' } }
  }
  if (clientOfMatter(invoice.matter_id).id !== clientId) {
    return {
      invoice_id: {
        en: 'This invoice belongs to another client. One client’s money can never pay for another.',
        ar: 'هذه الفاتورة تخص عميلًا آخر. لا يجوز استخدام أموال عميل لصالح عميل آخر.',
      },
    }
  }
  if (invoice.matter_id !== matterId) {
    return {
      invoice_id: {
        en: 'This invoice belongs to another matter of this client. Money is held for one matter at a time.',
        ar: 'هذه الفاتورة تخص ملفًا آخر لهذا العميل. تُحفظ الأموال لكل ملف على حدة.',
      },
    }
  }
  const balance = invoiceBalance(invoice)
  if (amount > balance) {
    return {
      amount: {
        en: `The transfer is above the invoice balance. AED ${withCommas(balance)} is still due.`,
        ar: `مبلغ التحويل أكبر من رصيد الفاتورة. المتبقي ${withCommas(balance)} درهم.`,
      },
    }
  }
  return null
}

const answer = (user: DbUser, movement: DbFundMovement, status = 200) => {
  persist()
  return HttpResponse.json({ data: toMovement(user, movement) }, { status })
}

function add(user: DbUser, values: Pick<DbFundMovement, 'client_id' | 'matter_id' | 'type' | 'direction' | 'amount' | 'date' | 'reason' | 'reference' | 'invoice_id' | 'reverses'>): DbFundMovement {
  // Money coming in is posted at once. Everything else waits for a second person.
  const posted = values.type === 'deposit'
  const movement: DbFundMovement = {
    ...values, id: nextId('CFM-', db.fundMovements), status: posted ? 'posted' : 'pending', requested_by: user.id, requested_at: nowIso(),
    decided_by: null, decided_at: posted ? nowIso() : null, rejection: null,
  }
  db.fundMovements.push(movement)
  if (!posted) {
    notify(
      { permission: 'client_funds.approve', matter_id: movement.matter_id, url: '/client-funds?tab=approvals', except: user.id },
      { en: 'Client money waiting for approval', ar: 'حركة أموال عملاء بانتظار الاعتماد' },
      { en: `${movement.id}, AED ${withCommas(movement.amount)}`, ar: `${movement.id}، ${withCommas(movement.amount)} درهم` },
    )
  }
  return movement
}

function decision(handler: (info: { movement: DbFundMovement; user: DbUser; request: Request }) => Response | Promise<Response>) {
  return financial('client_funds.approve', ({ request, params, user }) => {
    const movement = db.fundMovements.find((m) => m.id === params.id)
    if (!movement) return notFound(request)
    if (movement.requested_by === user.id) return fail(403, translate(request, OWN_REQUEST))
    if (movement.status !== 'pending') {
      return fail(409, translate(request, { en: 'This movement has already been decided.', ar: 'سبق البت في هذه الحركة.' }))
    }
    return handler({ movement, user, request })
  })
}

function statementOf(user: DbUser, clientId: string, matterId: string, from: string, to: string): FundsStatement {
  const posted = inOrder(movementsOf(clientId, matterId || undefined).filter((m) => m.status === 'posted'))
    .toSorted((a, b) => a.date.localeCompare(b.date))
  const start = from || posted[0]?.date || today()
  const end = to || today()
  const within = posted.filter((m) => m.date >= start && m.date <= end)
  const opening = fundBalance(posted.filter((m) => m.date < start))
  const total = (direction: 'in' | 'out') => sum(within.filter((m) => m.direction === direction).map((m) => m.amount))
  let balance = opening
  return {
    client: toParty(db.clients.find((c) => c.id === clientId)!),
    matter: matterId ? matterRef(user, matterId) : null,
    from: start,
    to: end,
    opening: toMoney(opening),
    money_in: toMoney(total('in')),
    money_out: toMoney(total('out')),
    closing: toMoney(opening + total('in') - total('out')),
    movements: within.map((m) => {
      balance += m.direction === 'in' ? m.amount : -m.amount
      return { ...toMovement(user, m), balance_after: toMoney(balance) }
    }),
    firm: toFirm(db.firm),
    prepared_at: nowIso(),
  }
}

export const fundHandlers = [
  http.get(url('/client-funds/summary'), guarded('client_funds.view', () => {
    const pending = db.fundMovements.filter((m) => m.status === 'pending')
    const clients = new Set(db.fundMovements.map((m) => m.client_id))
    const data: FundsSummary = {
      total: toMoney(fundBalance(db.fundMovements)),
      clients: [...clients].filter((id) => fundBalance(movementsOf(id)) > 0).length,
      pending: { count: pending.length, amount: toMoney(sum(pending.map((m) => m.amount))) },
    }
    return HttpResponse.json({ data })
  })),

  http.get(url('/client-funds/balances'), guarded('client_funds.view', ({ request, user }) => {
    const search = normalize(new URL(request.url).searchParams.get('search')?.trim() ?? '')
    const rows = [...new Set(db.fundMovements.map((m) => m.client_id))]
      .map((id) => toFundBalance(user, id))
      .filter((row) => normalize(`${row.id} ${row.client.name.en} ${row.client.name.ar}`).includes(search))
    return HttpResponse.json(paginate(request, rows, {
      client: (row) => translate(request, row.client.name),
      balance: (row) => parseHundredths(row.balance) ?? 0,
    }, '-balance'))
  })),

  http.get(url('/client-funds/balances/:id'), guarded('client_funds.view', ({ request, params, user }) =>
    db.clients.some((c) => c.id === params.id) ? HttpResponse.json({ data: toFundBalance(user, String(params.id)) }) : notFound(request),
  )),

  http.get(url('/client-funds/movements'), guarded('client_funds.view', ({ request, user }) => {
    const params = new URL(request.url).searchParams
    const search = normalize(params.get('search')?.trim() ?? '')
    const is = (name: string, value: string) => !params.get(name) || params.get(name) === value
    const asked = findMatter(params.get('matter'))
    if (asked && !canSeeMatter(user, asked)) return forbidden(request)
    const rows = db.fundMovements
      .filter((m) => is('client', m.client_id) && is('matter', m.matter_id) && is('type', m.type) && is('status', m.status))
      .map((m) => toMovement(user, m))
      .filter((m) => normalize([m.id, m.reference, m.invoice_id, m.client.name.en, m.client.name.ar].join(' ')).includes(search))
    return HttpResponse.json(paginate(request, rows, {
      date: (m) => `${m.date} ${m.id}`,
      client: (m) => translate(request, m.client.name),
      amount: (m) => parseHundredths(m.amount) ?? 0,
      status: (m) => MOVEMENT_STATUSES.indexOf(m.status),
    }, '-date'))
  })),

  // Open invoices that money held for this matter may pay.
  http.get(url('/client-funds/payable'), guarded('client_funds.manage', ({ request, user }) => {
    const matter = findMatter(new URL(request.url).searchParams.get('matter'))
    if (!matter) return notFound(request)
    if (!canSeeMatter(user, matter)) return forbidden(request)
    const rows = movementsOf(matter.client_id, matter.id)
    return HttpResponse.json({
      data: {
        available: toMoney(fundBalance(rows) - pendingOut(rows)),
        invoices: db.invoices.filter((i) => i.matter_id === matter.id && invoiceBalance(i) > 0).map((i) => toInvoiceItem(user, i)),
      },
    })
  })),

  http.get(url('/client-funds/statement'), guarded('client_funds.view', ({ request, user }) => {
    const params = new URL(request.url).searchParams
    const client = db.clients.find((c) => c.id === params.get('client'))
    if (!client) return notFound(request)
    const matter = params.get('matter') ? findMatter(params.get('matter')) : null
    if (matter === undefined || (matter && matter.client_id !== client.id)) return notFound(request)
    if (matter && !canSeeMatter(user, matter)) return forbidden(request)
    const [from, to] = [params.get('from') ?? '', params.get('to') ?? '']
    if (from && to && from > to) return invalid(request, { from: { en: 'The start date is after the end date.', ar: 'تاريخ البداية بعد تاريخ النهاية.' } })
    return HttpResponse.json({ data: statementOf(user, client.id, matter?.id ?? '', from, to) })
  })),

  http.post(url('/client-funds/movements'), financial('client_funds.manage', async ({ request, user }) => {
    const body = await readBody(request)
    const errors: Errors = {}
    const client = db.clients.find((c) => c.id === body.client_id)
    const matter = db.matters.find((m) => m.id === body.matter_id && canSeeMatter(user, m))
    const amount = parseHundredths(body.amount)
    const [date, reference] = [text(body.date), text(body.reference)]
    if (!isOneOf(REQUEST_TYPES, body.type)) errors.type = REQUIRED
    if (!client) errors.client_id = REQUIRED
    if (!matter) errors.matter_id = REQUIRED
    else if (client && matter.client_id !== client.id) {
      errors.matter_id = {
        en: 'This matter belongs to another client. One client’s money can never be used for another.',
        ar: 'هذا الملف يخص عميلًا آخر. لا يجوز استخدام أموال عميل لصالح عميل آخر.',
      }
    }
    if (!amount) errors.amount = INVALID
    if (!DATE.test(date)) errors.date = REQUIRED
    else if (date > today()) errors.date = { en: 'The date is in the future.', ar: 'التاريخ في المستقبل.' }
    else if (isClosed(date)) errors.date = CLOSED_PERIOD
    if (!reference) errors.reference = REQUIRED
    Object.assign(errors, reasonError(body.reason))
    if (Object.keys(errors).length > 0) return invalid(request, errors)
    const type = body.type as DbFundMovement['type']
    const invoiceId = type === 'transfer' ? text(body.invoice_id).toUpperCase() : null
    if (invoiceId !== null) {
      const problem = transferError(client!.id, matter!.id, invoiceId, amount!)
      if (problem) return invalid(request, problem)
    }
    if (type !== 'deposit') {
      const rows = movementsOf(client!.id, matter!.id)
      const available = fundBalance(rows) - pendingOut(rows)
      if (amount! > available) return invalid(request, { amount: tooLittle(available) })
    }
    const movement = add(user, {
      client_id: client!.id, matter_id: matter!.id, type, direction: type === 'deposit' ? 'in' : 'out', amount: amount!, date,
      reason: typed(body.reason), reference, invoice_id: invoiceId, reverses: null,
    })
    return answer(user, movement, 201)
  })),

  http.post(url('/client-funds/movements/:id/approve'), decision(({ movement, user, request }) => {
    const { client_id, matter_id, amount, direction, type, invoice_id } = movement
    const held = fundBalance(movementsOf(client_id, matter_id))
    if (direction === 'out' && amount > held) return invalid(request, { amount: tooLittle(held) })
    const invoice = db.invoices.find((i) => i.id === invoice_id)
    if (type === 'transfer') {
      const problem = transferError(client_id, matter_id, invoice_id ?? '', amount)
      if (problem) return invalid(request, problem)
    }
    Object.assign(movement, { status: 'posted', date: today(), decided_by: user.id, decided_at: nowIso() })
    // A transfer is a payment of the invoice; undoing one takes the payment back.
    if (invoice) {
      addPayment(user, invoice, {
        paid_on: today(), amount: type === 'reversal' ? -amount : amount, method: 'client_funds', reference: movement.id, movement_id: movement.id,
      })
      if (type === 'reversal') logInvoice(user, invoice, nowIso(), 'Payment from client funds reversed', 'عُكست دفعة من أموال العميل')
      else logInvoice(user, invoice, nowIso(), 'Paid from client funds', 'سداد من أموال العميل')
    }
    return answer(user, movement)
  })),

  http.post(url('/client-funds/movements/:id/reject'), decision(async ({ movement, user, request }) => {
    const { reason } = await readBody(request)
    const errors = reasonError(reason)
    if (errors) return invalid(request, errors)
    Object.assign(movement, { status: 'rejected', decided_by: user.id, decided_at: nowIso(), rejection: typed(reason) })
    return answer(user, movement)
  })),

  http.post(url('/client-funds/movements/:id/reverse'), financial('client_funds.manage', async ({ request, params, user }) => {
    const movement = db.fundMovements.find((m) => m.id === params.id)
    if (!movement) return notFound(request)
    if (!toMovement(user, movement).can.reverse) {
      return fail(409, translate(request, { en: 'This movement cannot be reversed, or has been already.', ar: 'لا يمكن عكس هذه الحركة، أو سبق عكسها.' }))
    }
    const body = await readBody(request)
    const errors = reasonError(body.reason)
    if (errors) return invalid(request, errors)
    if (movement.direction === 'in') {
      const rows = movementsOf(movement.client_id, movement.matter_id)
      const available = fundBalance(rows) - pendingOut(rows)
      if (movement.amount > available) return invalid(request, { reason: tooLittle(available) })
    }
    const reversal = add(user, {
      client_id: movement.client_id, matter_id: movement.matter_id, type: 'reversal', direction: movement.direction === 'in' ? 'out' : 'in',
      amount: movement.amount, date: today(), reason: typed(body.reason), reference: `REV-${movement.reference}`, invoice_id: movement.invoice_id,
      reverses: movement.id,
    })
    return answer(user, reversal, 201)
  })),
]
