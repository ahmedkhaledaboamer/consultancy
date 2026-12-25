import { http, HttpResponse } from 'msw'
import type { LocalizedText } from '@/lib/types'
import { typed } from '../access'
import { clientOfMatter, logInvoice } from '../billing'
import { db, persist } from '../db'
import { nowIso, today } from '../db/clock'
import { parseHundredths } from '../db/money'
import type { DbUser } from '../db/types'
import { statusOf } from '../e-invoice-status'
import { allPapers, countPapers, findPaper, hasSentNote, invoiceAccepted, missingDetails, toEInvoice, toEInvoiceItem, type Paper } from '../einvoicing'
import { fail, guarded, invalid, INVALID, isOneOf, notFound, paginate, readBody, REQUIRED, text, translate, url } from '../http'
import { financial } from '../idempotency'
import { notify } from '../notify'
import { buyerOf } from '../parties'
import { normalize } from '../text'
import { reasonError } from './clients'

type Errors = Record<string, LocalizedText>
const DATE = /^\d{4}-\d{2}-\d{2}$/
const FUTURE: LocalizedText = { en: 'The date is in the future.', ar: 'التاريخ في المستقبل.' }

const refuse = (request: Request, en: string, ar: string) => fail(409, translate(request, { en, ar }))
const answer = (data: unknown, status = 200) => {
  persist()
  return HttpResponse.json({ data }, { status })
}

function withPaper(handler: (info: { paper: Paper; user: DbUser; request: Request }) => Response | Promise<Response>) {
  return financial('billing.manage', ({ request, params, user }) => {
    const paper = findPaper(params.id)
    return paper ? handler({ paper, user, request }) : notFound(request)
  })
}

/** Everything about an e-invoice is in the history of its invoice, credit notes included. */
const log = (user: DbUser, { row, invoice }: Paper, en: string, ar: string) =>
  logInvoice(user, invoice, nowIso(), row === invoice ? `E-invoice ${en}` : `E-invoice of ${row.id} ${en}`, row === invoice ? `الفاتورة الإلكترونية: ${ar}` : `الفاتورة الإلكترونية للإشعار ${row.id}: ${ar}`)

export const eInvoicingHandlers = [
  http.get(url('/e-invoices'), guarded('billing.view', ({ request }) => {
    const params = new URL(request.url).searchParams
    const search = normalize(params.get('search')?.trim() ?? '')
    const [status, kind] = [params.get('status'), params.get('kind')]
    const rows = allPapers()
      .map(toEInvoiceItem)
      .filter((i) => (!status || (status === 'late' ? i.late : i.status === status)) && (!kind || i.kind === kind))
      .filter((i) => normalize([i.id, i.client.name.en, i.client.name.ar, i.reference].join(' ')).includes(search))
    const page = paginate(request, rows, {
      id: (i) => i.id, client: (i) => translate(request, i.client.name), issued_on: (i) => i.issued_on, send_by: (i) => i.send_by ?? '9999',
      total: (i) => parseHundredths(i.total) ?? 0,
    }, '-issued_on')
    return HttpResponse.json({ ...page, meta: { ...page.meta, counts: countPapers(), starts_on: db.eInvoicing.starts_on } })
  })),

  http.get(url('/e-invoices/:id'), guarded('billing.view', ({ request, params, user }) => {
    const paper = findPaper(params.id)
    return paper ? HttpResponse.json({ data: toEInvoice(user, paper) }) : notFound(request)
  })),

  // Only records what somebody did on the provider's own pages. Nothing is sent from here.
  http.post(url('/e-invoices/:id/submissions'), withPaper(async ({ paper, user, request }) => {
    const { row, invoice } = paper
    const record = row.e_invoice!
    const status = statusOf(record)
    if (status !== 'not_sent' && status !== 'rejected') {
      return refuse(request, 'This does not have to be sent, or was sent already.', 'لا يلزم إرسال هذا المستند، أو سبق إرساله.')
    }
    if (!invoiceAccepted(paper)) {
      return refuse(request, 'The e-invoice of the invoice has to be accepted first.', 'يجب أولًا قبول الفاتورة الإلكترونية للفاتورة نفسها.')
    }
    if (missingDetails(paper).length > 0) {
      return refuse(request, 'Details of the client or the firm are missing. Complete them first.', 'بيانات العميل أو المكتب غير مكتملة. أكملها أولًا.')
    }
    const body = await readBody(request)
    const errors: Errors = {}
    const [sent_on, reference] = [text(body.sent_on), text(body.reference)]
    const earliest = record.attempts.at(-1)?.answer?.on ?? row.issued_on
    if (!DATE.test(sent_on)) errors.sent_on = REQUIRED
    else if (sent_on > today()) errors.sent_on = FUTURE
    else if (sent_on < earliest) errors.sent_on = { en: 'The date is before the issue date or the last answer.', ar: 'التاريخ قبل تاريخ الإصدار أو آخر رد.' }
    if (!reference) errors.reference = REQUIRED
    if (Object.keys(errors).length > 0) return invalid(request, errors)
    const { provider, participant_id } = db.eInvoicing
    record.attempts.push({ provider, participant_id, sent_on, reference, by: user.id, at: nowIso(), answer: null })
    // The printed paper says the same as what was sent, also when a detail was put right in between.
    Object.assign(row, { firm: structuredClone(db.firm), buyer: buyerOf(clientOfMatter(invoice.matter_id)) })
    log(user, paper, `recorded as sent (${reference})`, `سُجّل إرسالها (${reference})`)
    return answer(toEInvoice(user, paper), 201)
  })),

  http.post(url('/e-invoices/:id/answer'), withPaper(async ({ paper, user, request }) => {
    const last = paper.row.e_invoice!.attempts.at(-1)
    if (!last) return refuse(request, 'This has not been sent yet.', 'لم يُرسل هذا المستند بعد.')
    if (hasSentNote(paper)) {
      return refuse(request, 'A credit note for this invoice has been sent, so the answer can no longer change.', 'أُرسل إشعار دائن لهذه الفاتورة، فلا يمكن تغيير الرد.')
    }
    const body = await readBody(request)
    const answered_on = text(body.answered_on)
    const errors: Errors = {}
    if (!isOneOf(['accepted', 'rejected'] as const, body.outcome)) errors.outcome = body.outcome ? INVALID : REQUIRED
    if (!DATE.test(answered_on)) errors.answered_on = REQUIRED
    else if (answered_on > today()) errors.answered_on = FUTURE
    else if (answered_on < last.sent_on) errors.answered_on = { en: 'The date is before it was sent.', ar: 'التاريخ قبل تاريخ الإرسال.' }
    const rejected = body.outcome === 'rejected'
    if (rejected) Object.assign(errors, reasonError(body.reason))
    if (Object.keys(errors).length > 0) return invalid(request, errors)
    last.answer = { outcome: rejected ? 'rejected' : 'accepted', on: answered_on, reason: rejected ? typed(body.reason) : null, by: user.id, at: nowIso() }
    log(user, paper, rejected ? 'rejected' : 'accepted', rejected ? 'مرفوضة' : 'مقبولة')
    if (rejected) {
      notify(
        { permission: 'billing.manage', url: `/billing/e-invoices/${paper.row.id}`, except: user.id },
        { en: 'E-invoice rejected', ar: 'رُفضت فاتورة إلكترونية' }, { en: paper.row.id, ar: paper.row.id },
      )
    }
    return answer(toEInvoice(user, paper))
  })),
]
