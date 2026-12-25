import type { FileKind } from '@/features/documents/types'
import type { IsoDate, IsoDateTime, LocalizedText, MatterRef, Person } from '@/lib/types'

export const TASK_STATUSES = ['todo', 'in_progress', 'in_review', 'done'] as const
export type TaskStatus = (typeof TASK_STATUSES)[number]

export const TASK_PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const
export type TaskPriority = (typeof TASK_PRIORITIES)[number]

/** Worked out by the API from the due date, Dubai time. Null when the task is done or has no date. */
export type DueState = 'overdue' | 'today' | 'later' | null

export interface TaskItem {
  id: string
  title: LocalizedText
  matter: MatterRef
  client: LocalizedText | null
  assignee: Person
  priority: TaskPriority
  due_on: IsoDate | null
  due: { state: DueState; days_overdue: number }
  status: TaskStatus
  checklist: { done: number; total: number }
  comments: number
  attachments: number
  can_edit: boolean
}

export interface ChecklistItem {
  id: string
  text: LocalizedText
  done: boolean
}

/** A confidential document is only counted, never named, for users who may not open it. */
export type TaskAttachment =
  | { restricted: false; id: string; title: LocalizedText; file_name: string; kind: FileKind }
  | { restricted: true; id: string; title: null; file_name: null; kind: null }

export interface TaskDetail extends Omit<TaskItem, 'checklist' | 'comments' | 'attachments'> {
  description: LocalizedText
  checklist: ChecklistItem[]
  comments: { id: string; text: LocalizedText; by: Person; created_at: IsoDateTime }[]
  attachments: TaskAttachment[]
  created_by: Person
  created_at: IsoDateTime
  completed_at: IsoDateTime | null
}

export interface TaskColumn {
  status: TaskStatus
  total: number
  tasks: TaskItem[]
}

export interface TaskFilters {
  search?: string
  matter?: string
  assignee?: string
  priority?: string
  status?: string
  due?: string
  mine?: string
  sort?: string
  page?: number
  per_page?: number
}

export interface TaskInput {
  title: string
  description: string
  matter_id: string
  assignee_id: string
  priority: TaskPriority
  due_on: string
  checklist: { id?: string; text: string; done: boolean }[]
}
