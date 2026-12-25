import type { LocalizedText } from '@/lib/types'
import { db } from './db'
import type { DbUser } from './db/types'
import type { DbUpload } from './db/types-work'
import { can } from './http'

export const NO_FILE: LocalizedText = {
  en: 'Choose a file and wait for it to finish uploading.', ar: 'اختر ملفًا وانتظر حتى يكتمل رفعه.',
}

export const FILE_GONE: LocalizedText = {
  en: 'This file is no longer in the browser’s storage. Demo uploads last for one session.',
  ar: 'لم يعد هذا الملف في ذاكرة المتصفح. تبقى الملفات المرفوعة في العرض التجريبي خلال الجلسة فقط.',
}

/** Files also belong to office expenses and to the papers of employees. */
export const canUpload = (user: DbUser) => can(user, 'documents.manage') || can(user, 'accounting.manage') || can(user, 'hr.manage')

/** A finished upload of this person that nothing uses yet. */
export const findUpload = (user: DbUser, id: unknown): DbUpload | undefined =>
  db.uploads.find((u) => u.id === id && u.user_id === user.id && u.received === u.size)

/** Call when the file goes to a document, so it cannot be used twice. */
export function takeUpload(upload: DbUpload): void {
  db.uploads = db.uploads.filter((u) => u !== upload)
}

export const fileOf = ({ id, file_name, mime, size }: DbUpload) => ({ file_name, mime, size, key: id })
