import { http, HttpResponse } from 'msw'
import {
  DOCUMENT_CATEGORIES, DOCUMENT_STATUSES, type DocumentRow, type FolderItem, type FolderView,
} from '@/features/documents/types'
import type { LocalizedText } from '@/lib/types'
import { canSeeMatter, matterTitle, typed } from '../access'
import { db, persist } from '../db'
import { nowIso } from '../db/clock'
import { parseHundredths, sum } from '../db/money'
import type { DbUser } from '../db/types'
import type { DbDocument, DbUpload } from '../db/types-work'
import { DOCX, drawFile, makeDocx } from '../demo-files'
import {
  addVersion, canOpenDocument, canSeeDocument, extensionOf, FILE_TYPES, logDocument, MAX_BYTES, registerDocument, toDocumentDetail,
  toDocumentRow, TRANSITIONS,
} from '../documents'
import { readFile, saveFile, SESSION_LIMIT } from '../files'
import {
  can, fail, forbidden, guarded, INVALID, invalid, isOneOf, notFound, paginate, readBody, REQUIRED, text, translate, url,
} from '../http'
import { nextId } from '../ids'
import { notifyClient } from '../portal'
import { activeTemplates } from '../template-store'
import { mergeTemplate } from '../templates'
import { normalize } from '../text'
import { canUpload, FILE_GONE, fileOf, findUpload, NO_FILE, takeUpload } from '../uploads'
import { reasonError } from './clients'

type Errors = Record<string, LocalizedText>
type Body = Record<string, unknown>

const CHUNK_BYTES = 512 * 1024
const DATE = /^\d{4}-\d{2}-\d{2}$/
const CLOSED: LocalizedText = { en: 'A closed matter cannot be changed.', ar: 'لا يمكن تعديل ملف مغلق.' }

const visibleDocuments = (user: DbUser) => db.documents.filter((d) => canSeeDocument(user, d))
const visibleMatters = (user: DbUser) => db.matters.filter((m) => canSeeMatter(user, m))

// ---------------------------------------------------------------------------------------------
// Uploads arrive in parts, so progress is real and a broken upload can go on where it stopped.

const parts = new Map<string, Blob[]>()

const SIGNATURES: Record<string, number[]> = {
  pdf: [0x25, 0x50, 0x44, 0x46], png: [0x89, 0x50, 0x4e, 0x47], jpg: [0xff, 0xd8, 0xff], jpeg: [0xff, 0xd8, 0xff],
  webp: [0x52, 0x49, 0x46, 0x46], docx: [0x50, 0x4b], xlsx: [0x50, 0x4b],
}

/** A file must be what its name says it is. */
async function isGenuine(file: Blob, fileName: string): Promise<boolean> {
  const signature = SIGNATURES[extensionOf(fileName)]
  const start = new Uint8Array(await file.slice(0, 8).arrayBuffer())
  return !signature || signature.every((byte, i) => start[i] === byte)
}

function storedBytes(): number {
  const others = [...db.officeExpenses.map((e) => e.receipt), ...db.supplierInvoices.map((s) => s.file), ...db.employeeDocuments.map((d) => d.file)]
  // The expense for a supplier's invoice shows the file of that invoice.
  const sizes = new Map(others.flatMap((file) => (file ? [[file.key, file.size]] : [])))
  return sum(db.documents.flatMap((d) => d.versions).map((version) => (version.key && !version.restored_from ? version.size : 0))) +
    sum(db.advocateFiles.map((file) => file.size)) + sum([...sizes.values()])
}


// ---------------------------------------------------------------------------------------------

type Handler = (info: { document: DbDocument; user: DbUser; request: Request; params: Record<string, unknown> }) => Response | Promise<Response>

/** Loads a document the user may open. Changes also need the document to be open for change. */
function withDocument(permission: 'documents.view' | 'documents.manage', handler: Handler, evenArchived = false) {
  return guarded(permission, ({ request, params, user }) => {
    const document = db.documents.find((d) => d.id === params.id)
    if (!document) return notFound(request)
    if (!canOpenDocument(user, document)) return forbidden(request)
    if (permission === 'documents.manage') {
      if (db.matters.find((m) => m.id === document.matter_id)?.status === 'closed') return fail(409, translate(request, CLOSED))
      if (document.archived && !evenArchived) {
        return fail(409, translate(request, { en: 'Restore this document from the archive first.', ar: 'استعد هذا المستند من الأرشيف أولًا.' }))
      }
    }
    return handler({ document, user, request, params })
  })
}

const answer = (user: DbUser, document: DbDocument, status = 200) => {
  persist()
  return HttpResponse.json({ data: toDocumentDetail(user, document) }, { status })
}

function readContract(value: unknown): { contract: DbDocument['contract']; errors: Errors } {
  if (!value || typeof value !== 'object') return { contract: null, errors: {} }
  const body = value as Body
  const errors: Errors = {}
  const [starts_on, ends_on, notice, amount] = [text(body.starts_on), text(body.ends_on), text(body.renewal_notice_days), text(body.value)]
  if (!text(body.parties)) errors['contract.parties'] = REQUIRED
  if (!DATE.test(starts_on)) errors['contract.starts_on'] = REQUIRED
  if (ends_on && !DATE.test(ends_on)) errors['contract.ends_on'] = INVALID
  else if (ends_on && ends_on < starts_on) {
    errors['contract.ends_on'] = { en: 'The end date is before the start date.', ar: 'تاريخ الانتهاء قبل تاريخ البدء.' }
  }
  if (notice && !/^\d{1,3}$/.test(notice)) errors['contract.renewal_notice_days'] = INVALID
  else if (notice && !ends_on) errors['contract.ends_on'] = REQUIRED
  if (amount && !parseHundredths(amount)) errors['contract.value'] = INVALID
  return {
    errors,
    contract: {
      parties: typed(body.parties), starts_on, ends_on: ends_on || null,
      renewal_notice_days: notice ? Number(notice) : null, value: amount ? parseHundredths(amount) : null,
    },
  }
}

/** Reads where the document goes and what it is. */
function readDetails(user: DbUser, body: Body) {
  const errors: Errors = {}
  const client = db.clients.find((c) => c.id === body.client_id)
  const matter = text(body.matter_id) ? visibleMatters(user).find((m) => m.id === body.matter_id) : undefined
  const folder = text(body.folder_id) ? db.folders.find((f) => f.id === body.folder_id) : undefined
  if (!text(body.title)) errors.title = REQUIRED
  if (!client) errors.client_id = REQUIRED
  if (text(body.matter_id) && (!matter || matter.client_id !== client?.id)) errors.matter_id = INVALID
  if (matter?.status === 'closed') errors.matter_id = CLOSED
  if (text(body.folder_id) && (!folder || folder.client_id !== client?.id || folder.matter_id !== (matter?.id ?? null))) errors.folder_id = INVALID
  if (!isOneOf(DOCUMENT_CATEGORIES, body.category)) errors.category = REQUIRED
  const { contract, errors: contractErrors } = readContract(body.category === 'contract' ? body.contract : null)
  Object.assign(errors, contractErrors)
  return {
    errors,
    details: {
      title: text(body.title),
      client_id: client?.id ?? '',
      matter_id: matter?.id ?? null,
      folder_id: folder?.id ?? null,
      category: body.category as DbDocument['category'],
      confidential: Boolean(body.confidential),
      contract,
    },
  }
}

function folderView(user: DbUser, place: { client: string | null; matter: string | null; folder: string | null }): FolderView | null {
  const documents = visibleDocuments(user).filter((d) => !d.archived)
  const count = (test: (d: DbDocument) => boolean) => documents.filter(test).length
  const client = db.clients.find((c) => c.id === place.client)
  const custom = (matterId: string | null): FolderItem[] =>
    db.folders
      .filter((f) => f.client_id === client?.id && f.matter_id === matterId)
      .map((f) => ({ kind: 'folder', id: f.id, name: f.name, count: count((d) => d.folder_id === f.id), confidential: false }))
  if (!place.client) {
    return {
      path: [],
      can_add: false,
      folders: db.clients
        .map((c): FolderItem => ({ kind: 'client', id: c.id, name: c.name, count: count((d) => d.client_id === c.id), confidential: false }))
        .filter((f) => f.count > 0 || !db.clients.find((c) => c.id === f.id)!.archived),
    }
  }
  if (!client) return null
  const path: FolderView['path'] = [{ kind: 'client', id: client.id, name: client.name }]
  if (place.matter) {
    const matter = visibleMatters(user).find((m) => m.id === place.matter && m.client_id === client.id)
    if (!matter) return null
    path.push({ kind: 'matter', id: matter.id, name: matterTitle(matter) })
  }
  if (place.folder) {
    const folder = db.folders.find((f) => f.id === place.folder && f.client_id === client.id && f.matter_id === (place.matter || null))
    if (!folder) return null
    return { path: [...path, { kind: 'folder', id: folder.id, name: folder.name }], folders: [], can_add: false }
  }
  const can_add = can(user, 'documents.manage')
  if (place.matter) return { path, folders: custom(place.matter), can_add }
  const matters = visibleMatters(user)
    .filter((m) => m.client_id === client.id)
    .map((m): FolderItem => ({
      kind: 'matter', id: m.id, name: matterTitle(m), count: count((d) => d.matter_id === m.id), confidential: m.confidential,
    }))
  return { path, folders: [...matters, ...custom(null)], can_add }
}

const listed = (user: DbUser, request: Request): DocumentRow[] => {
  const params = new URL(request.url).searchParams
  const search = normalize(params.get('search')?.trim() ?? '')
  const is = (name: string, value: string | null) => !params.get(name) || params.get(name) === value
  const show = params.get('show')
  return visibleDocuments(user)
    .filter((d) => is('client', d.client_id) && is('matter', d.matter_id) && is('folder', d.folder_id) && is('category', d.category))
    .filter((d) => (d.archived !== null) === (show === 'archived'))
    .map((d) => toDocumentRow(user, d))
    .filter((row) => {
      if (row.restricted) return !search && !params.get('status') && show !== 'ending'
      const client = row.client.name
      return is('status', row.status) && (show !== 'ending' || row.alert !== null) &&
        normalize([row.id, row.title.en, row.title.ar, row.file_name, client.en, client.ar].join(' ')).includes(search)
    })
}

export const documentHandlers = [
  http.get(url('/documents/settings'), guarded(null, ({ request, user }) =>
    !can(user, 'documents.view') && !canUpload(user) ? forbidden(request) : HttpResponse.json({ data: { max_bytes: MAX_BYTES, chunk_bytes: CHUNK_BYTES, extensions: Object.keys(FILE_TYPES) } }),
  )),

  http.get(url('/documents/folders'), guarded('documents.view', ({ request, user }) => {
    const params = new URL(request.url).searchParams
    const view = folderView(user, { client: params.get('client'), matter: params.get('matter'), folder: params.get('folder') })
    return view ? HttpResponse.json({ data: view }) : notFound(request)
  })),

  http.post(url('/documents/folders'), guarded('documents.manage', async ({ request, user }) => {
    const body = await readBody(request)
    const name = text(body.name)
    const client = db.clients.find((c) => c.id === body.client_id)
    const matter = text(body.matter_id) ? visibleMatters(user).find((m) => m.id === body.matter_id && m.client_id === client?.id) : null
    if (!client || matter === undefined) return notFound(request)
    if (!name) return invalid(request, { name: REQUIRED })
    const siblings = db.folders.filter((f) => f.client_id === client.id && f.matter_id === (matter?.id ?? null))
    if (siblings.some((f) => [f.name.en, f.name.ar].some((other) => normalize(other) === normalize(name)))) {
      return invalid(request, { name: { en: 'A folder with this name already exists here.', ar: 'يوجد مجلد بهذا الاسم هنا.' } })
    }
    const folder = { id: nextId('FLD-', db.folders, 3), client_id: client.id, matter_id: matter?.id ?? null, name: typed(name) }
    db.folders.push(folder)
    persist()
    return HttpResponse.json({ data: { id: folder.id, name: folder.name } }, { status: 201 })
  })),

  http.get(url('/documents/templates'), guarded('documents.manage', () =>
    HttpResponse.json({ data: activeTemplates().map(({ id, name, description, category, language }) => ({ id, name, description, category, language })) }),
  )),

  ...(['preview', 'documents'] as const).map((action) =>
    http.post(url(`/documents/templates/:id/${action}`), guarded('documents.manage', async ({ request, params, user }) => {
      const template = activeTemplates().find((row) => row.id === params.id)
      if (!template) return notFound(request)
      const body = await readBody(request)
      const client = db.clients.find((c) => c.id === body.client_id)
      const matter = visibleMatters(user).find((m) => m.id === body.matter_id && m.client_id === client?.id)
      const merged = mergeTemplate(template, { client, matter, date: text(body.date) })
      if (action === 'preview') return HttpResponse.json({ data: merged })
      const errors: Errors = {}
      if (!client) errors.client_id = REQUIRED
      if (!matter) errors.matter_id = REQUIRED
      else if (matter.status === 'closed') errors.matter_id = CLOSED
      if (!DATE.test(text(body.date))) errors.date = REQUIRED
      if (Object.keys(errors).length > 0) return invalid(request, errors)
      const document = registerDocument(user, {
        title: merged.title, client_id: client!.id, matter_id: matter!.id, category: template.category, body: merged.paragraphs,
        file: { file_name: `${template.id}-${matter!.id}.docx`, mime: DOCX, size: makeDocx(merged.title, merged.paragraphs).size, key: null },
      })
      return answer(user, document, 201)
    })),
  ),

  http.get(url('/documents'), guarded('documents.view', ({ request, user }) => {
    const title = (row: DocumentRow) => (row.restricted ? '' : translate(request, row.title))
    return HttpResponse.json(paginate(request, listed(user, request), {
      title,
      updated_at: (row) => row.updated_at,
      client: (row) => translate(request, row.client.name),
      status: (row) => (row.restricted ? -1 : DOCUMENT_STATUSES.indexOf(row.status)),
      size: (row) => (row.restricted ? 0 : row.size),
    }, '-updated_at'))
  })),

  http.post(url('/documents'), guarded('documents.manage', async ({ request, user }) => {
    const body = await readBody(request)
    const { errors, details } = readDetails(user, body)
    if (Object.keys(errors).length > 0) return invalid(request, errors)
    const upload = findUpload(user, body.upload_id)
    if (!upload) return invalid(request, { upload_id: NO_FILE })
    takeUpload(upload)
    return answer(user, registerDocument(user, { ...details, file: fileOf(upload) }), 201)
  })),

  http.get(url('/documents/:id'), withDocument('documents.view', ({ document, user }) =>
    HttpResponse.json({ data: toDocumentDetail(user, document) }),
  )),

  http.patch(url('/documents/:id'), withDocument('documents.manage', async ({ document, user, request }) => {
    const { errors, details } = readDetails(user, { ...(await readBody(request)), client_id: document.client_id, matter_id: document.matter_id })
    if (Object.keys(errors).length > 0) return invalid(request, errors)
    const { title, folder_id, category, confidential, contract } = details
    // Unchanged text keeps its translation.
    if (![document.title.en, document.title.ar].includes(title)) document.title = typed(title)
    const parties = document.contract?.parties
    if (contract && parties && [parties.en, parties.ar].includes(contract.parties.en)) contract.parties = parties
    Object.assign(document, { folder_id, category, confidential, contract })
    logDocument(user, document, 'details updated', 'حُدِّثت البيانات')
    return answer(user, document)
  })),

  http.post(url('/documents/:id/status'), withDocument('documents.manage', async ({ document, user, request }) => {
    const { status } = await readBody(request)
    if (!isOneOf(TRANSITIONS[document.status], status)) {
      return invalid(request, { status: { en: 'The document cannot move to this status.', ar: 'لا يمكن نقل المستند إلى هذه الحالة.' } })
    }
    document.status = status
    logDocument(user, document, 'status changed', 'تغيّرت الحالة')
    return answer(user, document)
  })),

  http.post(url('/documents/:id/versions'), withDocument('documents.manage', async ({ document, user, request }) => {
    const body = await readBody(request)
    if (document.status === 'signed') return fail(409, translate(request, SIGNED))
    const upload = findUpload(user, body.upload_id)
    if (!upload) return invalid(request, { upload_id: NO_FILE })
    takeUpload(upload)
    addVersion(user, document, { ...fileOf(upload), note: typed(body.note), restored_from: null })
    logDocument(user, document, `version ${document.versions.length} uploaded`, `رُفع الإصدار ${document.versions.length}`)
    return answer(user, document, 201)
  })),

  // Restoring adds a copy on top, so no version ever disappears.
  http.post(url('/documents/:id/versions/:number/restore'), withDocument('documents.manage', ({ document, user, request, params }) => {
    if (document.status === 'signed') return fail(409, translate(request, SIGNED))
    const old = document.versions.find((v) => v.number === Number(params.number))
    if (!old || old === document.versions.at(-1)) return notFound(request)
    const { file_name, mime, size, key, number } = old
    addVersion(user, document, { file_name, mime, size, key, note: { en: '', ar: '' }, restored_from: number })
    logDocument(user, document, `version ${number} restored`, `استُعيد الإصدار ${number}`)
    return answer(user, document, 201)
  })),

  http.get(url('/documents/:id/versions/:number/file'), withDocument('documents.view', async ({ document, request, params }) => {
    const version = document.versions.find((v) => v.number === Number(params.number))
    if (!version) return notFound(request)
    const file = version.key ? await readFile(version.key) : await drawFile(document, version)
    if (!file) {
      return fail(410, translate(request, FILE_GONE))
    }
    return new HttpResponse(file, {
      headers: { 'Content-Type': version.mime, 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(version.file_name)}` },
    })
  })),

  http.post(url('/documents/:id/share'), withDocument('documents.manage', async ({ document, user, request }) => {
    const { shared } = await readBody(request)
    document.shared = shared ? { by: user.id, at: nowIso() } : null
    if (shared && !document.confidential) {
      notifyClient(document, '/portal/documents', { en: 'A document was shared with you', ar: 'شورك معك مستند' }, { en: 'Open your documents to see it', ar: 'افتح مستنداتك لعرضه' })
    }
    if (shared) logDocument(user, document, 'marked as shared with the client', 'حُدِّد كمستند مشترك مع العميل')
    else logDocument(user, document, 'no longer shared with the client', 'لم يعد مشتركًا مع العميل')
    return answer(user, document)
  })),

  http.post(url('/documents/:id/archive'), withDocument('documents.manage', async ({ document, user, request }) => {
    const { reason } = await readBody(request)
    const errors = reasonError(reason)
    if (errors) return invalid(request, errors)
    document.archived = { reason: typed(reason), by: user.id, at: nowIso() }
    document.shared = null
    logDocument(user, document, 'archived', 'أُرشف')
    return answer(user, document)
  })),

  http.post(url('/documents/:id/unarchive'), withDocument('documents.manage', ({ document, user }) => {
    document.archived = null
    logDocument(user, document, 'restored from the archive', 'استُعيد من الأرشيف')
    return answer(user, document)
  }, true)),

  http.post(url('/uploads'), guarded(null, async ({ request, user }) => {
    if (!canUpload(user)) return forbidden(request)
    const body = await readBody(request)
    const [file_name, size] = [text(body.file_name), Number(body.size)]
    const mime = FILE_TYPES[extensionOf(file_name)]
    if (!mime) return invalid(request, { file: { en: 'This type of file is not accepted.', ar: 'هذا النوع من الملفات غير مقبول.' } })
    if (!Number.isInteger(size) || size < 1) return invalid(request, { file: { en: 'The file is empty.', ar: 'الملف فارغ.' } })
    if (size > MAX_BYTES) return invalid(request, { file: { en: 'The file is larger than 10 MB.', ar: 'حجم الملف أكبر من 10 ميغابايت.' } })
    if (storedBytes() + size > SESSION_LIMIT) return fail(507, translate(request, NO_ROOM))
    const upload: DbUpload = { id: `UPL-${Date.now()}-${db.uploads.length}`, user_id: user.id, file_name, mime, size, received: 0 }
    db.uploads.push(upload)
    parts.set(upload.id, [])
    persist()
    return HttpResponse.json({ data: { id: upload.id, received: 0, size } }, { status: 201 })
  })),

  http.put(url('/uploads/:id'), guarded(null, async ({ request, params, user }) => {
    if (!canUpload(user)) return forbidden(request)
    const upload = db.uploads.find((u) => u.id === params.id && u.user_id === user.id)
    const received = parts.get(String(params.id))
    if (!upload || !received) return notFound(request)
    const offset = Number(new URL(request.url).searchParams.get('offset'))
    const part = await request.blob()
    // A part that arrives twice is ignored; the answer says where to go on.
    if (offset === upload.received && offset + part.size <= upload.size) {
      received.push(part)
      upload.received += part.size
    }
    if (upload.received === upload.size) {
      const file = new Blob(received, { type: upload.mime })
      const discard = () => {
        parts.delete(upload.id)
        db.uploads = db.uploads.filter((u) => u !== upload)
      }
      if (!(await isGenuine(file, upload.file_name))) {
        discard()
        return invalid(request, { file: { en: 'The content of this file does not match its type.', ar: 'محتوى الملف لا يطابق نوعه.' } })
      }
      try {
        await saveFile(upload.id, file)
      } catch {
        discard()
        return fail(507, translate(request, NO_ROOM))
      }
      parts.delete(upload.id)
    }
    persist()
    return HttpResponse.json({ data: { id: upload.id, received: upload.received, size: upload.size } })
  })),

  http.delete(url('/uploads/:id'), guarded(null, ({ request, params, user }) => {
    if (!canUpload(user)) return forbidden(request)
    parts.delete(String(params.id))
    db.uploads = db.uploads.filter((u) => u.id !== params.id || u.user_id !== user.id)
    persist()
    return new HttpResponse(null, { status: 204 })
  })),
]

const SIGNED: LocalizedText = {
  en: 'A signed document cannot be replaced. Upload the new text as a separate document.',
  ar: 'لا يمكن استبدال مستند موقّع. ارفع النص الجديد كمستند مستقل.',
}
const NO_ROOM: LocalizedText = {
  en: 'There is no room left for this file. The demo keeps up to 100 MB per session, or less if the browser is short of space.',
  ar: 'لا تتوفر مساحة كافية لهذا الملف. يحتفظ العرض التجريبي بما يصل إلى 100 ميغابايت في الجلسة، أو أقل إذا كانت مساحة المتصفح محدودة.',
}
