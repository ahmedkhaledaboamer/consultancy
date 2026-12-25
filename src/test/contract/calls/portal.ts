import { db } from '@/mocks/db'
import { as, MATTER, send } from '../harness'

export default async function portal() {
  as('client')
  await send('getPortalSummary')
  const [matter] = await send<{ id: string }[]>('listPortalMatters', { query: { sort: 'title' } })
  await send('getPortalMatter', { path: { id: matter!.id } })
  const [document] = await send<{ id: string }[]>('listPortalDocuments', { query: { search: 'a', sort: 'title' } })
  await send('downloadPortalDocument', { path: { id: document!.id } })
  for (const version of db.documents.find((row) => row.id === document!.id)!.versions) version.key = 'lost'
  await send('downloadPortalDocument', { path: { id: document!.id }, status: 410 })
  const [invoice] = await send<{ id: string }[]>('listPortalInvoices', { query: { per_page: 100 } })
  await send('listPortalInvoices', { query: { status: 'overdue', sort: '-balance' } })
  await send('getPortalInvoice', { path: { id: invoice!.id } })
  // Another client’s matter does not exist here.
  await send('getPortalMatter', { path: { id: MATTER }, status: 404 })

  // An account that lost its client sees nothing at all.
  delete db.users.find((user) => user.demo && user.role === 'client')!.client_id
  for (const id of ['getPortalSummary', 'listPortalMatters', 'listPortalDocuments', 'listPortalInvoices']) await send(id, { status: 404 })
}
