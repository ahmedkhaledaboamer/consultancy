import type { TaskStatus } from '@/features/tasks/types'

export interface TaskStatusRequest {
  status: TaskStatus
}

export interface ChecklistRequest {
  done: boolean
}

export interface CommentRequest {
  text: string
}

export interface AttachmentRequest {
  document_id: string
}
