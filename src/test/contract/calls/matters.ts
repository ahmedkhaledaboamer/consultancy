import { db } from '@/mocks/db'
import { as, HIDDEN_MATTER, numbered, send } from '../harness'

const NOTE = 'Everything is finished'
const party = { role: 'opponent', relation: null, type: 'company', name_en: 'Sample Opponent LLC', name_ar: '', identifier: '', phone: '', email: '' }
const checklist = ['work', 'documents', 'invoices', 'funds', 'client']

export default async function matters() {
  await send('listMatters', { query: { status: 'active', search: 'claim', sort: 'client' } })
  await send('listMatters', { query: { type: 'advisory', lead: 'usr_003', client: 'CL-1022' } })
  await send('getMatterBoard', { query: { lead: 'usr_002' } })
  const { id } = await send<{ id: string }>('createMatter', { body: { client_id: 'CL-1003' } })
  await send('updateMatter', { path: { id }, body: { type: 'litigation', title_en: '', title_ar: '', description: '', details: {} }, status: 422 })
  await send('updateMatter', {
    path: { id },
    body: { type: 'litigation', title_en: 'Sample claim', title_ar: '', description: 'A sample.', details: { court: 'dubai_labour', stage: 'pre_action' } },
  })
  await send('updateMatter', { path: { id }, body: { lead_id: 'usr_003', team_ids: ['usr_007'], confidential: true } })
  for (const fee of [
    { type: 'fixed', amount: '20000.00' }, { type: 'hourly', hourly_rate: '900.00', cap: '' },
    { type: 'milestone', milestones: [{ title: 'Filing', amount: '5000.00' }] }, { type: 'retainer', monthly_amount: '4000.00', hours_included: '10' },
  ]) await send('updateMatter', { path: { id }, body: { fee } })
  await send('addMatterParty', { path: { id }, body: {}, status: 422 })
  const { parties } = await send<{ parties: { id: string }[] }>('addMatterParty', { path: { id }, body: party })
  const partyId = parties[0]!.id
  await send('updateMatterParty', { path: { id, partyId }, body: { ...party, name_ar: 'خصم تجريبي' } })
  await send('updateMatterParty', { path: { id, partyId }, body: {}, status: 422 })
  await send('changeMatterStatus', { path: { id }, body: { status: 'active' }, status: 422 })
  await send('changeMatterStatus', { path: { id }, body: { status: 'conflict_review' } })
  await send('getMatter', { path: { id } })
  await send('listMatterActivity', { path: { id } })
  await send('removeMatterParty', { path: { id, partyId } })
  await send('changeMatterStatus', { path: { id }, body: { status: 'closed', checklist, note: NOTE } })
  await send('updateMatter', { path: { id }, body: { confidential: false }, status: 409 })
  await send('changeMatterStatus', { path: { id }, body: { status: 'active' }, status: 409 })
  await send('addMatterParty', { path: { id }, body: party, status: 409 })
  await send('updateMatterParty', { path: { id: numbered(db.matters, '-001'), partyId: 'PTY-001' }, body: party, status: 409 })
  await send('removeMatterParty', { path: { id: numbered(db.matters, '-001'), partyId: 'PTY-001' }, status: 409 })

  as('consultant')
  // Confidential, and this consultant does not work on it.
  const hidden = { id: HIDDEN_MATTER }
  await send('getMatter', { path: hidden, status: 403 })
  await send('listMatterActivity', { path: hidden, status: 403 })
  await send('changeMatterStatus', { path: hidden, body: { status: 'on_hold' }, status: 403 })
  await send('listMatters')
  await send('getMatterBoard')
}
