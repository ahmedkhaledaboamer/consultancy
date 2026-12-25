import type {
  ContractAlert, DocumentDetail, DocumentRow, FileKind, StoredDocumentStatus,
} from '@/features/documents/types'
import type { LocalizedText } from '@/lib/types'
import { canSeeMatter, matterRef, person, typed, worksOn } from './access'
import { record } from './activity'
import { db } from './db'
import { addDays, daysBetween, nowIso, today } from './db/clock'
import { toMoney } from './db/money'
import type { DbUser } from './db/types'
import type { DbDocument, DbDocumentVersion } from './db/types-work'
import { can } from './http'
import { nextId } from './ids'

export const MAX_BYTES = 10 * 1024 * 1024
/** Extension to type. Nothing that a browser could run is on the list. */
export const FILE_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  txt: 'text/plain',
}
export const extensionOf = (fileName: string) => fileName.split('.').pop()!.toLowerCase()
export const kindOf = (mime: string): FileKind =>
  mime === 'application/pdf' ? 'pdf' : mime.startsWith('image/') ? 'image' : 'other'

/** How long before the notice date, and before the end date, a contract is flagged. */
const WARNING_DAYS = 30

export const TRANSITIONS: Record<StoredDocumentStatus, StoredDocumentStatus[]> = {
  draft: ['in_review'],
  in_review: ['draft', 'approved'],
  approved: ['draft', 'signed'],
  signed: [],
}

const findMatter = (id: string | null) => db.matters.find((m) => m.id === id)

/** Whether the document may be listed at all. */
export function canSeeDocument(user: DbUser, document: DbDocument): boolean {
  const matter = findMatter(document.matter_id)
  return can(user, 'documents.view') && (!matter || canSeeMatter(user, matter))
}

/** Whether its title, details and file may be read. */
export function canOpenDocument(user: DbUser, document: DbDocument): boolean {
  if (!canSeeDocument(user, document)) return false
  if (!document.confidential || can(user, 'documents.view_confidential')) return true
  // An accountant never gets in, even through a matter.
  if (!can(user, 'documents.manage')) return false
  const matter = findMatter(document.matter_id)
  return document.created_by === user.id || (matter
    ? worksOn(user, matter)
    : db.clients.find((c) => c.id === document.client_id)?.consultant_id === user.id)
}

export function contractAlert({ contract }: DbDocument): ContractAlert | null {
  if (!contract?.ends_on) return null
  const days = daysBetween(today(), contract.ends_on)
  const notice_by = contract.renewal_notice_days === null ? null : addDays(contract.ends_on, -contract.renewal_notice_days)
  if (days < 0) return { state: 'expired', notice_by, days_remaining: days }
  if (notice_by && today() >= addDays(notice_by, -WARNING_DAYS) && today() <= notice_by) {
    return { state: 'notice', notice_by, days_remaining: daysBetween(today(), notice_by) }
  }
  return days <= WARNING_DAYS ? { state: 'ending', notice_by, days_remaining: days } : null
}

export const documentStatus = (document: DbDocument) =>
  contractAlert(document)?.state === 'expired' ? 'expired' : document.status

export function toDocumentRow(user: DbUser, document: DbDocument): DocumentRow {
  const client = db.clients.find((c) => c.id === document.client_id)!
  const version = document.versions.at(-1)!
  const base = {
    id: document.id,
    client: { id: client.id, name: client.name },
    matter: document.matter_id ? matterRef(user, document.matter_id) : null,
    category: document.category,
    updated_at: version.at,
  }
  if (!canOpenDocument(user, document)) return { ...base, restricted: true }
  const folder = db.folders.find((f) => f.id === document.folder_id)
  return {
    ...base,
    restricted: false,
    title: document.title,
    folder: folder ? { id: folder.id, name: folder.name } : null,
    status: documentStatus(document),
    confidential: document.confidential,
    shared_with_client: document.shared !== null,
    archived: document.archived !== null,
    version: version.number,
    file_name: version.file_name,
    kind: kindOf(version.mime),
    size: version.size,
    alert: document.archived ? null : contractAlert(document),
  }
}

/** Only for users who passed canOpenDocument. */
export function toDocumentDetail(user: DbUser, document: DbDocument): DocumentDetail {
  const row = toDocumentRow(user, document)
  if (row.restricted) throw new Error('Asked for the details of a restricted document')
  const manage = can(user, 'documents.manage') && findMatter(document.matter_id)?.status !== 'closed'
  const active = manage && !document.archived
  return {
    ...row,
    created_by: person(document.created_by),
    created_at: document.created_at,
    contract: document.contract && {
      ...document.contract,
      value: document.contract.value === null ? null : toMoney(document.contract.value),
    },
    versions: document.versions.toReversed().map(({ number, file_name, mime, size, note, restored_from, by, at }) => ({
      number, file_name, mime, kind: kindOf(mime), size, note, restored_from, uploaded_by: person(by), uploaded_at: at,
    })),
    shared: document.shared && { by: person(document.shared.by), at: document.shared.at },
    archive: document.archived && { ...document.archived, by: person(document.archived.by) },
    allowed_statuses: active ? TRANSITIONS[document.status] : [],
    can: { edit: active, upload_version: active && document.status !== 'signed', share: active, archive: manage },
  }
}

export interface NewDocument {
  title: LocalizedText | string
  client_id: string
  matter_id?: string | null
  /** Puts the addition into the history of this case too. */
  case_id?: string
  folder_id?: string | null
  category: DbDocument['category']
  confidential?: boolean
  contract?: DbDocument['contract']
  file: { file_name: string; mime: string; size: number; key: string | null }
  body?: string[] | null
  origin?: DbDocument['origin']
}

/**
 * Registers a document whose file is already stored. The caller checks the user's access and calls
 * persist(). Other modules use it to file what they produce, such as a judgment.
 */
export function registerDocument(user: DbUser, input: NewDocument): DbDocument {
  const at = nowIso()
  const document: DbDocument = {
    id: nextId('DOC-', db.documents),
    title: typeof input.title === 'string' ? typed(input.title) : input.title,
    client_id: input.client_id,
    matter_id: input.matter_id ?? null,
    folder_id: input.folder_id ?? null,
    category: input.category,
    status: 'draft',
    confidential: input.confidential ?? false,
    shared: null,
    archived: null,
    contract: input.contract ?? null,
    versions: [{ number: 1, ...input.file, note: { en: '', ar: '' }, restored_from: null, by: user.id, at }],
    body: input.body ?? null,
    origin: input.origin ?? null,
    created_by: user.id,
    created_at: at,
  }
  db.documents.push(document)
  logDocument(user, document, 'added', 'أُضيف', input.case_id)
  return document
}

export function addVersion(
  user: DbUser,
  document: DbDocument,
  version: Omit<DbDocumentVersion, 'number' | 'by' | 'at'>,
): void {
  document.versions.push({ ...version, number: document.versions.length + 1, by: user.id, at: nowIso() })
  // An approval only covers the file that was approved.
  if (document.status !== 'draft') document.status = 'draft'
}

/** By reference only: the history is open to people who may not open the document. */
export const logDocument = (user: DbUser, document: DbDocument, en: string, ar: string, case_id?: string) =>
  record(
    user,
    { client_id: document.client_id, ...(document.matter_id && { matter_id: document.matter_id }), case_id },
    `Document ${document.id} ${en}`,
    `المستند ${document.id}: ${ar}`,
  )
