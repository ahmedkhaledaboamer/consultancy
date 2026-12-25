import type { StoredDocumentStatus } from '@/features/documents/types'
import type { LocalizedText } from '@/lib/types'

export interface FolderInput {
  name: string
  client_id: string
  /** Empty for a folder directly under the client. */
  matter_id: string
}

export interface CreatedFolder {
  id: string
  name: LocalizedText
}

export interface DocumentStatusRequest {
  status: StoredDocumentStatus
}

export interface DocumentVersionRequest {
  upload_id: string
  note: string
}

export interface DocumentShareRequest {
  shared: boolean
}

export interface UploadRequest {
  file_name: string
  /** Bytes */
  size: number
}
