import { vi } from 'vitest'
import { db } from '@/mocks/db'
import { today } from '@/mocks/db/clock'
import { as, send, upload } from '../harness'

const REASON = 'Checked against the file'

export default async function documents() {
  await send('getDocumentSettings')
  await send('getDocumentFolders')
  await send('getDocumentFolders', { query: { client: 'CL-1006', matter: 'MAT-2025-005', folder: 'FLD-001' } })
  await send('getDocumentFolders', { query: { client: 'NOPE' }, status: 404 })
  await send('createDocumentFolder', { body: { name: 'Sample folder', client_id: 'CL-1006', matter_id: '' } })
  await send('createDocumentFolder', { body: { name: 'Sample folder', client_id: 'CL-1006', matter_id: '' }, status: 422 })
  await send('createDocumentFolder', { body: { name: 'Sample folder', client_id: 'NOPE', matter_id: '' }, status: 404 })
  await send('listDocuments', { query: { client: 'CL-1006', matter: 'MAT-2025-005', sort: 'title', per_page: 20 } })
  await send('listDocuments', { query: { search: 'report', status: 'approved', category: 'evidence', folder: 'FLD-001' } })
  await send('listDocuments', { query: { show: 'archived' } })

  const terms = { parties: 'Sample Seller and Sample Buyer', starts_on: today(), ends_on: '2030-12-31', renewal_notice_days: '30', value: '10000.00' }
  const details = { title: 'Sample contract', client_id: 'CL-1006', matter_id: 'MAT-2025-005', folder_id: 'FLD-001', category: 'contract', confidential: false, contract: terms }
  const { id } = await send<{ id: string }>('createDocument', { body: { ...details, upload_id: await upload() } })
  await send('createDocument', { body: details, status: 422 })
  await send('updateDocument', { path: { id }, body: { ...details, title: 'Sample contract, signed copy' } })
  await send('updateDocument', { path: { id }, body: { ...details, title: '' }, status: 422 })
  await send('changeDocumentStatus', { path: { id }, body: { status: 'signed' }, status: 422 })
  await send('addDocumentVersion', { path: { id }, body: { upload_id: 'NOPE', note: '' }, status: 422 })
  await send('addDocumentVersion', { path: { id }, body: { upload_id: await upload('second.pdf'), note: 'Corrected' } })
  await send('restoreDocumentVersion', { path: { id, number: 1 } })
  await send('getDocument', { path: { id } })
  await send('downloadDocumentVersion', { path: { id, number: 1 } })
  await send('downloadDocumentVersion', { path: { id: 'DOC-0006', number: 1 } })
  db.documents.find((row) => row.id === id)!.versions[0]!.key = 'lost'
  await send('downloadDocumentVersion', { path: { id, number: 1 }, status: 410 })
  await send('shareDocument', { path: { id }, body: { shared: true } })
  await send('shareDocument', { path: { id }, body: { shared: false } })
  for (const status of ['in_review', 'approved', 'signed']) await send('changeDocumentStatus', { path: { id }, body: { status } })
  await send('addDocumentVersion', { path: { id }, body: { upload_id: 'NOPE', note: '' }, status: 409 })
  await send('restoreDocumentVersion', { path: { id, number: 1 }, status: 409 })
  await send('archiveDocument', { path: { id }, body: { reason: '' }, status: 422 })
  await send('archiveDocument', { path: { id }, body: { reason: REASON } })
  await send('updateDocument', { path: { id }, body: details, status: 409 })
  await send('changeDocumentStatus', { path: { id }, body: { status: 'draft' }, status: 409 })
  await send('shareDocument', { path: { id }, body: { shared: true }, status: 409 })
  await send('archiveDocument', { path: { id }, body: { reason: REASON }, status: 409 })
  await send('unarchiveDocument', { path: { id } })
  await send('unarchiveDocument', { path: { id: 'DOC-0001' }, status: 409 })

  await send('listDocumentTemplates')
  const choice = { client_id: 'CL-1006', matter_id: 'MAT-2025-005', date: today() }
  await send('previewDocumentTemplate', { path: { id: 'nda-en' }, body: choice })
  await send('previewDocumentTemplate', { path: { id: 'closing-ar' }, body: { client_id: '', matter_id: '', date: '' } })
  await send('createDocumentFromTemplate', { path: { id: 'nda-en' }, body: { client_id: '', matter_id: '', date: '' }, status: 422 })
  await send('createDocumentFromTemplate', { path: { id: 'nda-en' }, body: choice })

  const other = await send<{ id: string }>('startUpload', { body: { file_name: 'wrong.pdf', size: 5 } })
  await send('sendUploadPart', { path: { id: other.id }, query: { offset: 0 }, body: new Blob(['plain']), status: 422 })
  const full = await send<{ id: string }>('startUpload', { body: { file_name: 'note.txt', size: 5 } })
  vi.stubGlobal('indexedDB', { open: () => { throw new Error('No room') } })
  await send('sendUploadPart', { path: { id: full.id }, query: { offset: 0 }, body: new Blob(['plain']), status: 507 })
  vi.unstubAllGlobals()
  const dropped = await send<{ id: string }>('startUpload', { body: { file_name: 'note.txt', size: 5 } })
  await send('cancelUpload', { path: { id: dropped.id } })
  db.advocateFiles.push({
    id: 'ADF-0001', advocate_id: 'ADV-001', file_name: 'large.pdf', mime: 'application/pdf', size: 100 * 1024 * 1024, key: 'large', uploaded_by: 'usr_001',
    uploaded_at: `${today()}T09:00:00+04:00`,
  })
  await send('startUpload', { body: { file_name: 'note.txt', size: 5 }, status: 507 })

  as('consultant')
  await send('listDocuments', { query: { per_page: 100 } })
  await send('getDocument', { path: { id: 'DOC-0032' }, status: 403 })
  await send('downloadDocumentVersion', { path: { id: 'DOC-0032', number: 1 }, status: 403 })
  as('accountant')
  await send('listDocuments', { query: { per_page: 100 } })
}
