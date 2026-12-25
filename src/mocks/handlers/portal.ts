import { http, HttpResponse } from 'msw'
import { PORTAL_INVOICE_STATUSES } from '@/features/portal/types'
import { drawFile } from '../demo-files'
import type { DbUser } from '../db/types'
import { fail, guarded, notFound, paginate, translate, url } from '../http'
import { readFile } from '../files'
import {
  clientOf, documentsOf, invoicesOf, mattersOf, sharedVersion, toPortalDocument, toPortalInvoice, toPortalInvoiceDetail, toPortalMatter,
  toPortalMatterDetail, toSummary,
} from '../portal'
import { parseHundredths } from '../db/money'
import { normalize } from '../text'
import { FILE_GONE } from '../uploads'

type Handler = (info: { request: Request; params: Record<string, unknown>; user: DbUser }) => Response | Promise<Response>

/** For client users only, and always limited to their own client. Anything else does not exist for them. */
const portal = (handler: Handler) =>
  guarded('portal.view', (info) => (clientOf(info.user) ? handler(info) : notFound(info.request)))

export const portalHandlers = [
  http.get(url('/portal/summary'), portal(({ user }) => HttpResponse.json({ data: toSummary(user) }))),

  http.get(url('/portal/matters'), portal(({ request, user }) =>
    HttpResponse.json(paginate(request, mattersOf(user).map(toPortalMatter), { opened_on: (m) => m.opened_on, title: (m) => translate(request, m.title) }, '-opened_on')),
  )),
  http.get(url('/portal/matters/:id'), portal(({ request, params, user }) => {
    const matter = mattersOf(user).find((m) => m.id === params.id)
    return matter ? HttpResponse.json({ data: toPortalMatterDetail(user, matter) }) : notFound(request)
  })),

  http.get(url('/portal/documents'), portal(({ request, user }) => {
    const search = normalize(new URL(request.url).searchParams.get('search')?.trim() ?? '')
    const rows = documentsOf(user).map(toPortalDocument).filter((d) => normalize([d.title.en, d.title.ar, d.file_name].join(' ')).includes(search))
    return HttpResponse.json(paginate(request, rows, { shared_at: (d) => d.shared_at, title: (d) => translate(request, d.title) }, '-shared_at'))
  })),
  http.get(url('/portal/documents/:id/file'), portal(async ({ request, params, user }) => {
    const document = documentsOf(user).find((d) => d.id === params.id)
    const version = document && sharedVersion(document)
    if (!document || !version) return notFound(request)
    const file = version.key ? await readFile(version.key) : await drawFile(document, version)
    return file ? new HttpResponse(file, { headers: { 'Content-Type': version.mime } }) : fail(410, translate(request, FILE_GONE))
  })),

  http.get(url('/portal/invoices'), portal(({ request, user }) => {
    const status = new URL(request.url).searchParams.get('status')
    const rows = invoicesOf(user).map(toPortalInvoice).filter((i) => !status || i.status === status)
    return HttpResponse.json(paginate(request, rows, {
      issued_on: (i) => `${i.issued_on} ${i.id}`, due_on: (i) => i.due_on, total: (i) => parseHundredths(i.total) ?? 0, balance: (i) => parseHundredths(i.balance) ?? 0,
      status: (i) => PORTAL_INVOICE_STATUSES.indexOf(i.status),
    }, '-issued_on'))
  })),
  http.get(url('/portal/invoices/:id'), portal(({ request, params, user }) => {
    const invoice = invoicesOf(user).find((i) => i.id === params.id)
    return invoice ? HttpResponse.json({ data: toPortalInvoiceDetail(user, invoice) }) : notFound(request)
  })),
]
