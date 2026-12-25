import { db } from '@/mocks/db'
import { addDays, today } from '@/mocks/db/clock'
import { as, numbered, send, sendTwice } from '../harness'

const REASON = 'The city of the buyer does not exist'

export default async function einvoicing() {
  as('accountant')
  await send('listEInvoices', { query: { search: 'inv', status: 'late', kind: 'invoice', sort: 'send_by' } })
  await send('listEInvoices', { query: { per_page: 100 } })
  // Sent twice, because the first one was rejected.
  await send('getEInvoice', { path: { id: numbered(db.invoices, '-0021') } })
  // One in every state, with private persons, confidential matters and a credit note among them.
  for (const { id } of [...db.invoices.filter((row) => !row.draft), ...db.creditNotes]) await send('getEInvoice', { path: { id } })
  await send('getEInvoice', { path: { id: db.invoices.find((row) => row.draft)!.id }, status: 404 })

  const rejected = { path: { id: numbered(db.invoices, '-0026') } }
  const sent = { sent_on: today(), reference: 'PRV-1' }
  await send('recordEInvoiceSent', { ...rejected, body: { ...sent, sent_on: addDays(today(), 1) }, status: 422 })
  await sendTwice('recordEInvoiceSent', { ...rejected, body: sent })
  await send('recordEInvoiceSent', { ...rejected, body: sent, status: 409 })
  await send('recordEInvoiceAnswer', { ...rejected, body: { outcome: 'rejected', answered_on: today(), reason: 'no' }, status: 422 })
  await sendTwice('recordEInvoiceAnswer', { ...rejected, body: { outcome: 'rejected', answered_on: today(), reason: REASON } })
  await send('recordEInvoiceAnswer', { ...rejected, body: { outcome: 'accepted', answered_on: today(), reason: '' } })

  const waiting = { path: { id: numbered(db.invoices, '-0029') } }
  await send('recordEInvoiceAnswer', { ...waiting, body: { outcome: 'accepted', answered_on: today(), reason: '' }, status: 409 })
  await send('recordEInvoiceSent', { path: { id: numbered(db.creditNotes, '-0001') }, body: sent })
  await send('getEInvoice', rejected)
}
