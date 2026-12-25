import { addDays, today } from '@/mocks/db/clock'
import { as, send } from '../harness'

const REASON = 'Checked against the file'
export const person = {
  type: 'individual', name_en: 'Sample Person', name_ar: 'شخص تجريبي', consultant_id: 'usr_003', phone: '+971 50 000 0000', email: 'sample@client.example',
  address: 'Sample street 1', city: 'Dubai', emirate: 'dubai', region: '', country: 'AE', participant_id: '', preferred_language: 'en', source: 'referral', nationality: 'AE', id_type: 'passport', id_number: 'P0000001',
  id_expires_on: addDays(today(), 900), in_business: false, trn: '',
}
const company = {
  type: 'company', name_en: 'Sample Trading LLC', name_ar: 'شركة تجريبية', consultant_id: 'usr_003', phone: '+971 4 000 0000', email: 'office@client.example',
  address: 'Sample street 2', city: 'Riyadh', emirate: '', region: 'Riyadh Province', country: 'SA', participant_id: '', preferred_language: 'ar', source: 'referral', licence_number: 'L-00001', licence_authority: 'det',
  licence_expires_on: addDays(today(), 400), trn: '', signatory_en: 'Sample Signatory', signatory_ar: 'مفوض تجريبي',
  owners: [{ name_en: 'Sample Owner', name_ar: 'مالك تجريبي', percent: '100.00' }],
}

export default async function clients() {
  await send('listConsultants')
  await send('listClients', { query: { search: 'llc', status: 'active', sort: '-created_on', page: 1, per_page: 5 } })
  await send('listClients', { query: { type: 'individual', risk: 'low', consultant: 'usr_003', kyc: 'approved' } })
  await send('findDuplicateClients', { query: { name_en: 'Al Noor', name_ar: '', identifier: '' } })
  const { id } = await send<{ id: string }>('createClient', { body: company })
  await send('createClient', { body: { ...person, in_business: true, trn: '100999999900003', participant_id: '1009999999' } })
  await send('getClient', { path: { id } })
  await send('updateClient', { path: { id }, body: { ...company, city: 'Sharjah', emirate: 'sharjah', country: 'AE', phone: '+971 4 111 1111' } })
  await send('updateClient', { path: { id }, body: {}, status: 422 })
  const documents = ['trade_licence', 'memorandum', 'signatory_id', 'owner_ids', 'proof_of_address', 'vat_certificate']
    .map((key) => ({ key, received: true, expires_on: null }))
  await send('decideClientKyc', { path: { id }, body: { decision: 'approved', reason: REASON }, status: 422 })
  await send('saveClientKyc', { path: { id }, body: { risk: 'low', pep: false, screening: 'clear', documents } })
  await send('saveClientKyc', { path: { id }, body: { risk: 'extreme' }, status: 422 })
  await send('decideClientKyc', { path: { id }, body: { decision: 'approved', reason: REASON } })
  const contact = { name_en: 'Sample Contact', name_ar: '', position: 'Manager', phone: '+971 50 111 1111', email: '', primary: true }
  const added = await send<{ id: string }>('addClientContact', { path: { id }, body: contact })
  await send('addClientContact', { path: { id }, body: {}, status: 422 })
  await send('updateClientContact', { path: { id, contactId: added.id }, body: { ...contact, position: 'Director' } })
  await send('updateClientContact', { path: { id, contactId: added.id }, body: {}, status: 422 })
  await send('removeClientContact', { path: { id, contactId: added.id } })
  await send('archiveClient', { path: { id }, body: { reason: 'short' }, status: 422 })
  await send('archiveClient', { path: { id: 'CL-1006' }, body: { reason: REASON }, status: 422 })
  await send('archiveClient', { path: { id }, body: { reason: REASON } })
  await send('restoreClient', { path: { id } })
  await send('listClientActivity', { path: { id } })
  as('accountant')
  await send('getClient', { path: { id: 'CL-1016' } })
}
