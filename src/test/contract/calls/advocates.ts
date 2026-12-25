import { db } from '@/mocks/db'
import { today } from '@/mocks/db/clock'
import { as, send, sendTwice, upload } from '../harness'

const advocate = {
  name_en: 'Sample Advocate', name_ar: 'محامٍ تجريبي', firm_en: 'Sample Advocates', firm_ar: 'مكتب محاماة تجريبي', licence_number: 'S-0001', authority_id: 'dubai',
  licence_expires_on: '2030-12-31', court_ids: ['dubai_first_instance'], languages: ['ar', 'en'], phone: '+971 4 000 0000', email: 'office@advocate.example', address: 'Sample street 3, Dubai',
}
const payment = { amount: '500.00', paid_on: today(), method: 'bank_transfer', reference: 'ADVPAY-0001' }

export default async function advocates() {
  as('admin')
  await send('listAdvocates', { query: { search: 'a', licence: 'valid', court: 'dubai_first_instance', sort: 'outstanding' } })
  await send('listAdvocateOptions')
  const { id } = await send<{ id: string }>('createAdvocate', { body: advocate })
  await send('updateAdvocate', { path: { id }, body: { ...advocate, phone: '+971 4 222 2222' } })
  await send('updateAdvocate', { path: { id }, body: { ...advocate, email: 'none' }, status: 422 })
  await send('getAdvocate', { path: { id: 'ADV-001' } })
  await send('listAdvocateCases', { path: { id: 'ADV-001' } })
  await send('listAdvocateAgreements', { path: { id: 'ADV-002' } })
  await send('createAdvocateAgreement', {
    path: { id: 'ADV-002' }, body: { case_id: 'CASE-006', basis: 'per_stage', rate: '', stages: [{ level: 'first_instance', amount: '9000.00' }], signed_on: today(), document: await upload('agreement.pdf') },
  })
  await send('createAdvocateAgreement', { path: { id: 'ADV-002' }, body: {}, status: 422 })
  await send('addAdvocateDocument', { path: { id }, body: { file: null }, status: 422 })
  const paper = await send<{ id: string }>('addAdvocateDocument', { path: { id }, body: { file: await upload('licence.pdf') } })
  await send('listAdvocateDocuments', { path: { id } })
  await send('downloadAdvocateDocument', { path: { id, file: paper.id } })
  db.advocateFiles.find((row) => row.id === paper.id)!.key = 'lost'
  await send('downloadAdvocateDocument', { path: { id, file: paper.id }, status: 410 })

  as('accountant')
  await send('listAdvocates')
  await send('getAdvocate', { path: { id: 'ADV-001' } })
  await send('listAdvocateAgreements', { path: { id: 'ADV-002' } })
  await sendTwice('recordAdvocatePayment', { path: { id: 'AFA-007' }, body: payment })
  await send('recordAdvocatePayment', { path: { id: 'AFA-007' }, body: { ...payment, amount: '99999.00' }, status: 422 })
}
