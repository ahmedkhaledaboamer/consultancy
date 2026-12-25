import type { IsoDate, IsoDateTime, LocalizedText, MatterRef, Money, Person } from '@/lib/types'

export const DOCUMENT_STATUSES = ['draft', 'in_review', 'approved', 'signed', 'expired'] as const
export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number]
/** "expired" is worked out by the API from the contract's end date, never chosen. */
export type StoredDocumentStatus = Exclude<DocumentStatus, 'expired'>

export const DOCUMENT_CATEGORIES = [
  'contract', 'pleading', 'judgment', 'evidence', 'correspondence', 'identity', 'finance', 'other',
] as const
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number]

export type FileKind = 'pdf' | 'image' | 'other'

export interface DocumentVersion {
  number: number
  file_name: string
  mime: string
  kind: FileKind
  size: number
  note: LocalizedText
  /** Set when this version is a copy of an older one that was restored. */
  restored_from: number | null
  uploaded_by: Person
  uploaded_at: IsoDateTime
}

export interface ContractTerms {
  parties: LocalizedText
  starts_on: IsoDate
  ends_on: IsoDate | null
  /** Days before the end date by which notice must be given. */
  renewal_notice_days: number | null
  value: Money | null
}

/** Counted by the API: "notice" means the last day to give notice is near. */
export interface ContractAlert {
  state: 'notice' | 'ending' | 'expired'
  notice_by: IsoDate | null
  days_remaining: number
}

interface DocumentBase {
  id: string
  client: { id: string; name: LocalizedText }
  matter: MatterRef | null
  category: DocumentCategory
  updated_at: IsoDateTime
}

/** The API says that a confidential document exists, and nothing about what is in it. */
export interface RestrictedDocument extends DocumentBase {
  restricted: true
}

export interface DocumentItem extends DocumentBase {
  restricted: false
  title: LocalizedText
  folder: { id: string; name: LocalizedText } | null
  status: DocumentStatus
  confidential: boolean
  shared_with_client: boolean
  archived: boolean
  version: number
  file_name: string
  kind: FileKind
  size: number
  alert: ContractAlert | null
}

export type DocumentRow = DocumentItem | RestrictedDocument

export interface DocumentDetail extends DocumentItem {
  created_by: Person
  created_at: IsoDateTime
  contract: ContractTerms | null
  versions: DocumentVersion[]
  shared: { by: Person; at: IsoDateTime } | null
  archive: { by: Person; at: IsoDateTime; reason: LocalizedText } | null
  allowed_statuses: StoredDocumentStatus[]
  can: { edit: boolean; upload_version: boolean; share: boolean; archive: boolean }
}

export interface FolderItem {
  /** "client" and "matter" folders exist by themselves; "folder" is one that somebody made. */
  kind: 'client' | 'matter' | 'folder'
  id: string
  name: LocalizedText
  count: number
  confidential: boolean
}

export interface Place {
  client?: string
  matter?: string
  folder?: string
}

export interface FolderView {
  path: { kind: FolderItem['kind']; id: string; name: LocalizedText }[]
  folders: FolderItem[]
  can_add: boolean
}

export interface DocumentFilters extends Place {
  search?: string
  status?: string
  category?: string
  /** `ending`: contracts with an alert. `archived`: archived documents only. */
  show?: string
  sort?: string
  page?: number
  per_page?: number
}

export interface DocumentSettings {
  max_bytes: number
  chunk_bytes: number
  extensions: string[]
}

export interface Upload {
  id: string
  received: number
  size: number
}

export interface DocumentInput {
  upload_id?: string
  title: string
  client_id: string
  matter_id: string
  folder_id: string
  category: DocumentCategory
  confidential: boolean
  contract: ContractInput | null
}

export interface ContractInput {
  parties: string
  starts_on: string
  ends_on: string
  renewal_notice_days: string
  value: string
}

export interface TemplateSummary {
  id: string
  name: LocalizedText
  description: LocalizedText
  category: DocumentCategory
  language: 'en' | 'ar'
}

export interface TemplatePreview {
  title: string
  language: 'en' | 'ar'
  paragraphs: string[]
  fields: { key: string; label: LocalizedText; value: string | null }[]
}

export interface TemplateInput {
  client_id: string
  matter_id: string
  date: string
}
