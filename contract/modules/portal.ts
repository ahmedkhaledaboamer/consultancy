import { SEARCH } from '../text'
import type { ContractModule } from '../types'

const OWN = 'Only what belongs to the client of the user. A confidential matter, and everything that belongs to it, does not exist here. Anything else answers 404.'
const NO_CLIENT = 'The account belongs to no client.'
// A record of somebody else is no 403 here, because that would say that it exists.
const STAFF = 'The user is not a client.'

export const portal: ContractModule = {
  name: 'portal',
  title: 'Client portal',
  description: 'What a client may read: their matters, shared documents, invoices, hearings to come and money held. Every answer is put together field by field. A client user gets 403 from every other section, except signing in and notifications.',
  sources: ['src/features/portal/types.ts'],
  operations: [
    {
      id: 'getPortalSummary', method: 'get', path: '/portal/summary', service: ['portalApi.summary'], access: 'portal.view', matter: OWN,
      summary: 'The first page of the portal: open matters, what is due, documents, money held and the next hearing.',
      errors: { 403: STAFF, 404: NO_CLIENT },
      ok: { status: 200, one: 'PortalSummary' },
      rules: ['`held` leaves out money that is held for a confidential matter. See the open questions.'],
    },
    {
      id: 'listPortalMatters', method: 'get', path: '/portal/matters', service: ['portalApi.matters'], access: 'portal.view', matter: OWN,
      summary: 'The matters of the client.',
      errors: { 403: STAFF, 404: NO_CLIENT },
      ok: { status: 200, page: 'PortalMatter', sort: ['opened_on', 'title'], defaultSort: '-opened_on' },
      rules: ['Matters that are active, on hold or closed. A draft or a matter in conflict review is not listed.'],
    },
    {
      id: 'getPortalMatter', method: 'get', path: '/portal/matters/{id}', service: ['portalApi.matter'], access: 'portal.view', matter: OWN,
      summary: 'One matter with its hearings to come, shared documents, invoices and money held.',
      errors: { 403: STAFF },
      ok: { status: 200, one: 'PortalMatterDetail' },
      rules: ['A hearing shows its time, kind and court. Preparation, people, room and link stay inside the firm.', 'Tasks, time, notes, parties, deadlines and the conflict check are never shown.'],
    },
    {
      id: 'listPortalDocuments', method: 'get', path: '/portal/documents', service: ['portalApi.documents'], access: 'portal.view', matter: OWN,
      summary: 'Documents that were shared with the client.',
      query: { search: `${SEARCH} Looks in the title and the file name.` },
      errors: { 403: STAFF, 404: NO_CLIENT },
      ok: { status: 200, page: 'PortalDocument', sort: ['shared_at', 'title'], defaultSort: '-shared_at' },
      rules: [
        'Shared documents that are neither archived nor confidential.',
        'The version is the newest one at the moment of sharing. A later one stays inside the firm until the document is shared again. Title and category are the present ones.',
      ],
    },
    {
      id: 'downloadPortalDocument', method: 'get', path: '/portal/documents/{id}/file', service: ['portalApi.documentFile'], access: 'portal.view', matter: OWN,
      summary: 'The file of a shared document, in the version that was shared.',
      errors: { 403: STAFF, 410: 'The file is no longer stored.' },
      ok: { status: 200, file: true },
      audit: null,
    },
    {
      id: 'listPortalInvoices', method: 'get', path: '/portal/invoices', service: ['portalApi.invoices'], access: 'portal.view', matter: OWN,
      summary: 'Issued invoices of the client.',
      query: { status: 'PortalInvoiceStatus|The status as the client reads it: `due` stands for `issued`.' },
      errors: { 403: STAFF, 404: NO_CLIENT },
      ok: { status: 200, page: 'PortalInvoice', sort: ['issued_on', 'due_on', 'total', 'balance', 'status'], defaultSort: '-issued_on' },
      rules: ['Drafts and cancelled drafts are never shown.'],
    },
    {
      id: 'getPortalInvoice', method: 'get', path: '/portal/invoices/{id}', service: ['portalApi.invoice'], access: 'portal.view', matter: OWN,
      summary: 'One invoice, also to print.',
      errors: { 403: STAFF },
      ok: { status: 200, one: 'PortalInvoiceDetail' },
      rules: [
        'Recorded time is one line for each tax rate, with the hours but without who did what.',
        'Credit notes show as one amount in `credited`. Their documents are not in the portal.',
        'The firm details are those of the issue date.',
        'There is no online payment.',
      ],
    },
  ],
}
