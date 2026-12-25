import type { AttachedFile } from '@/features/advocates/types'
import type { ActionTask } from '@/features/hearings/types'
import type { DocumentCategory } from '@/features/documents/types'
import type { LocalizedText } from '@/lib/types'
import { person } from './access'
import { db } from './db'
import { nowIso } from './db/clock'
import type { DbAdvocateFile, DbCase } from './db/litigation-types'
import type { DbUser } from './db/types'
import type { DbDocument, DbUpload } from './db/types-work'
import { canOpenDocument, registerDocument } from './documents'
import { text } from './http'
import { nextId } from './ids'
import { canSeeTask } from './tasks'
import { fileOf, findUpload, NO_FILE, takeUpload } from './uploads'

// Where cases, hearings and deadlines meet the documents and tasks modules.

/** What the court files are filed as. The kind is kept as the origin of the document. */
const CATEGORIES = {
  case: 'pleading', judgment: 'judgment', proof: 'evidence', agreement: 'contract',
} satisfies Record<string, DocumentCategory>
type CaseFileKind = keyof typeof CATEGORIES

/** Finds the finished upload a form refers to. It is only used up once the form is saved. */
export function readUpload(user: DbUser, value: unknown): { upload: DbUpload | null; error?: LocalizedText } {
  if (!text(value)) return { upload: null }
  const upload = findUpload(user, value)
  return upload ? { upload } : { upload: null, error: NO_FILE }
}

/** Files an upload as a document of the case's matter. */
export function addCaseFile(user: DbUser, row: DbCase, upload: DbUpload, kind: CaseFileKind): string {
  takeUpload(upload)
  return registerDocument(user, {
    title: upload.file_name.replace(/\.[^.]+$/, ''),
    client_id: db.matters.find((m) => m.id === row.matter_id)!.client_id,
    matter_id: row.matter_id,
    case_id: row.id,
    category: CATEGORIES[kind],
    file: fileOf(upload),
    origin: { type: kind, id: row.id },
  }).id
}

function toFile(document: DbDocument): AttachedFile {
  const { file_name, size, mime } = document.versions.at(-1)!
  return {
    id: document.id, document_id: document.id, name: file_name, size, mime, kind: document.origin?.type ?? 'case',
    uploaded_by: person(document.created_by), uploaded_at: document.created_at,
  }
}

/** Null when there is none, or when this person may not open it. */
export function findFile(user: DbUser, id: string | null): AttachedFile | null {
  const document = db.documents.find((d) => d.id === id)
  return document && canOpenDocument(user, document) ? toFile(document) : null
}

const openFiles = (user: DbUser, test: (document: DbDocument) => boolean) =>
  db.documents.filter((d) => test(d) && !d.archived && canOpenDocument(user, d)).toReversed().map(toFile)

/** Newest first. */
export const caseFiles = (user: DbUser, row: DbCase): AttachedFile[] =>
  openFiles(user, (d) => d.origin?.id === row.id && d.origin.type in CATEGORIES)

// The papers of an advocate, such as a licence, belong to no client, so they stay with the advocate.

export function addAdvocateFile(user: DbUser, advocateId: string, upload: DbUpload): AttachedFile {
  takeUpload(upload)
  const file: DbAdvocateFile = {
    ...fileOf(upload), id: nextId('ADF-', db.advocateFiles), advocate_id: advocateId, uploaded_by: user.id, uploaded_at: nowIso(),
  }
  db.advocateFiles.push(file)
  return toAdvocateFile(file)
}

const toAdvocateFile = (file: DbAdvocateFile): AttachedFile => ({
  id: file.id, document_id: null, name: file.file_name, size: file.size, mime: file.mime, kind: 'advocate',
  uploaded_by: person(file.uploaded_by), uploaded_at: file.uploaded_at,
})

/** The advocate's own papers and the fee agreements, newest first. `allowed` decides about each case. */
export function advocateFiles(user: DbUser, advocateId: string, allowed: (caseId: string) => boolean): AttachedFile[] {
  const agreements = db.agreements.filter((a) => a.advocate_id === advocateId && allowed(a.case_id)).map((a) => a.document_id)
  return [
    ...db.advocateFiles.filter((file) => file.advocate_id === advocateId).map(toAdvocateFile),
    ...openFiles(user, (d) => agreements.includes(d.id)),
  ].toSorted((a, b) => b.uploaded_at.localeCompare(a.uploaded_at))
}

/** The task made from an action, as it is now. Somebody who may not open the task only learns that it exists. */
export function findTask(user: DbUser, id: string | null): ActionTask | null {
  const task = db.tasks.find((row) => row.id === id)
  if (!task) return null
  return { id: task.id, details: canSeeTask(user, task) ? { title: task.title, assignee: person(task.assignee_id), due_on: task.due_on } : null }
}
