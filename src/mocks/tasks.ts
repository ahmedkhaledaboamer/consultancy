import type { DueState, TaskDetail, TaskItem } from '@/features/tasks/types'
import type { LocalizedText } from '@/lib/types'
import { canSeeMatter, matterRef, person, typed } from './access'
import { record } from './activity'
import { db } from './db'
import { daysBetween, nowIso, today } from './db/clock'
import type { DbUser } from './db/types'
import type { DbTask } from './db/types-work'
import { canOpenDocument, kindOf } from './documents'
import { can } from './http'
import { nextId } from './ids'
import { notify } from './notify'

/** A consultant's own tasks: given to them, made by them, or on a matter they lead. */
export function canSeeTask(user: DbUser, task: DbTask): boolean {
  const matter = db.matters.find((m) => m.id === task.matter_id)!
  if (!can(user, 'tasks.view') || !canSeeMatter(user, matter)) return false
  return can(user, 'tasks.view_all') || task.assignee_id === user.id || task.created_by === user.id || matter.lawyer_id === user.id
}

export const canEditTask = (user: DbUser, task: DbTask) =>
  can(user, 'tasks.manage') && canSeeTask(user, task) && db.matters.find((m) => m.id === task.matter_id)!.status !== 'closed'

/** Staff who can be given a task on this matter. */
export function canBeAssigned(userId: string, matterId: string): boolean {
  const assignee = db.users.find((u) => u.id === userId)
  const matter = db.matters.find((m) => m.id === matterId)
  return Boolean(assignee && matter && can(assignee, 'tasks.manage') && canSeeMatter(assignee, matter))
}

function dueOf(task: DbTask): TaskItem['due'] {
  if (!task.due_on || task.status === 'done') return { state: null, days_overdue: 0 }
  const days = daysBetween(task.due_on, today())
  const state: DueState = days > 0 ? 'overdue' : days === 0 ? 'today' : 'later'
  return { state, days_overdue: Math.max(0, days) }
}

export function toTaskItem(user: DbUser, task: DbTask): TaskItem {
  const matter = db.matters.find((m) => m.id === task.matter_id)!
  return {
    id: task.id,
    title: task.title,
    matter: matterRef(user, task.matter_id),
    client: canSeeMatter(user, matter) ? db.clients.find((c) => c.id === matter.client_id)!.name : null,
    assignee: person(task.assignee_id),
    priority: task.priority,
    due_on: task.due_on,
    due: dueOf(task),
    status: task.status,
    checklist: { done: task.checklist.filter((item) => item.done).length, total: task.checklist.length },
    comments: task.comments.length,
    attachments: task.document_ids.length,
    can_edit: canEditTask(user, task),
  }
}

export const toTaskDetail = (user: DbUser, task: DbTask): TaskDetail => ({
  ...toTaskItem(user, task),
  description: task.description,
  checklist: task.checklist,
  comments: task.comments.map(({ id, text, by, at }) => ({ id, text, by: person(by), created_at: at })),
  attachments: task.document_ids.map((id) => {
    const document = db.documents.find((d) => d.id === id)!
    const { file_name, mime } = document.versions.at(-1)!
    return canOpenDocument(user, document)
      ? { restricted: false, id, title: document.title, file_name, kind: kindOf(mime) }
      : { restricted: true, id, title: null, file_name: null, kind: null }
  }),
  created_by: person(task.created_by),
  created_at: task.created_at,
  completed_at: task.completed_at,
})

export interface NewTask {
  title: LocalizedText | string
  description?: LocalizedText | string
  matter_id: string
  /** Puts the new task into the history of this case too. */
  case_id?: string
  assignee_id: string
  priority?: DbTask['priority']
  due_on?: string | null
  checklist?: string[]
  document_ids?: string[]
  /** What the task came from, such as { type: 'hearing', id: 'HRG-001' }. */
  origin?: DbTask['origin']
}

const localized = (text: LocalizedText | string) => (typeof text === 'string' ? typed(text) : text)

/**
 * Creates a task and tells the person it is for. The caller checks the user's access and canBeAssigned,
 * and calls persist(). Other modules use it to turn their own actions into tasks.
 */
export function createTask(user: DbUser, input: NewTask): DbTask {
  const task: DbTask = {
    id: nextId('TSK-', db.tasks),
    title: localized(input.title),
    description: localized(input.description ?? ''),
    matter_id: input.matter_id,
    assignee_id: input.assignee_id,
    priority: input.priority ?? 'normal',
    due_on: input.due_on ?? null,
    status: 'todo',
    checklist: (input.checklist ?? []).map((text, i) => ({ id: `CI-${i + 1}`, text: typed(text), done: false })),
    comments: [],
    document_ids: input.document_ids ?? [],
    origin: input.origin ?? null,
    created_by: user.id,
    created_at: nowIso(),
    completed_at: null,
  }
  db.tasks.push(task)
  logTask(user, task, 'created', 'أُنشئت', input.case_id)
  tellAssignee(user, task)
  return task
}

export function tellAssignee(user: DbUser, task: DbTask): void {
  if (task.assignee_id === user.id) return
  notify(
    { permission: 'tasks.view', matter_id: task.matter_id, user_id: task.assignee_id, url: `/tasks/${task.id}` },
    { en: 'New task for you', ar: 'مهمة جديدة لك' },
    task.title,
  )
}

/** By reference only: people who see the matter do not see every task on it. */
export function logTask(user: DbUser, task: DbTask, en: string, ar: string, case_id?: string): void {
  const { client_id } = db.matters.find((m) => m.id === task.matter_id)!
  record(user, { client_id, matter_id: task.matter_id, case_id }, `Task ${task.id} ${en}`, `المهمة ${task.id}: ${ar}`)
}
