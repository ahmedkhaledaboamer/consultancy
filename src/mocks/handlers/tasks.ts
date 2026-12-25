import { http, HttpResponse } from 'msw'
import { TASK_PRIORITIES, TASK_STATUSES, type TaskColumn } from '@/features/tasks/types'
import type { LocalizedText } from '@/lib/types'
import { canSeeMatter, person, typed } from '../access'
import { db, persist } from '../db'
import { nowIso } from '../db/clock'
import type { DbUser } from '../db/types'
import type { DbTask } from '../db/types-work'
import { canOpenDocument } from '../documents'
import { fail, forbidden, guarded, INVALID, invalid, isOneOf, notFound, paginate, readBody, REQUIRED, text, translate, url } from '../http'
import { canBeAssigned, canEditTask, canSeeTask, createTask, logTask, tellAssignee, toTaskDetail, toTaskItem } from '../tasks'
import { normalize } from '../text'

type Errors = Record<string, LocalizedText>

function filtered(user: DbUser, request: Request): DbTask[] {
  const params = new URL(request.url).searchParams
  const search = normalize(params.get('search')?.trim() ?? '')
  const is = (name: string, value: string | null) => !params.get(name) || params.get(name) === value
  return db.tasks.filter((task) => {
    if (!canSeeTask(user, task)) return false
    const item = toTaskItem(user, task)
    return is('matter', task.matter_id) && is('assignee', task.assignee_id) && is('priority', task.priority) && is('due', item.due.state) &&
      (params.get('mine') !== '1' || task.assignee_id === user.id) &&
      normalize([task.id, task.title.en, task.title.ar, item.client?.en, item.client?.ar].join(' ')).includes(search)
  })
}

const NO_DATE = '9999-12-31'

function readTask(user: DbUser, body: Record<string, unknown>) {
  const errors: Errors = {}
  const matter = db.matters.find((m) => m.id === body.matter_id && canSeeMatter(user, m))
  const [title, assignee_id, due_on] = [text(body.title), text(body.assignee_id), text(body.due_on)]
  if (!title) errors.title = REQUIRED
  if (!matter) errors.matter_id = REQUIRED
  else if (matter.status === 'closed') errors.matter_id = { en: 'A closed matter cannot be changed.', ar: 'لا يمكن تعديل ملف مغلق.' }
  if (!assignee_id) errors.assignee_id = REQUIRED
  else if (matter && !canBeAssigned(assignee_id, matter.id)) {
    errors.assignee_id = { en: 'This person cannot see this matter.', ar: 'لا يملك هذا الشخص صلاحية الاطلاع على هذا الملف.' }
  }
  if (!isOneOf(TASK_PRIORITIES, body.priority)) errors.priority = REQUIRED
  if (due_on && !/^\d{4}-\d{2}-\d{2}$/.test(due_on)) errors.due_on = INVALID
  const checklist = (Array.isArray(body.checklist) ? (body.checklist as Record<string, unknown>[]) : [])
    .map((item) => ({ id: text(item.id), text: text(item.text), done: Boolean(item.done) }))
    .filter((item) => item.text)
  return {
    errors,
    values: {
      title, description: text(body.description), matter_id: matter?.id ?? '', assignee_id,
      priority: body.priority as DbTask['priority'], due_on: due_on || null, checklist,
    },
  }
}

function withTask(change: boolean, handler: (info: { task: DbTask; user: DbUser; request: Request; params: Record<string, unknown> }) => Response | Promise<Response>) {
  return guarded(change ? 'tasks.manage' : 'tasks.view', ({ request, params, user }) => {
    const task = db.tasks.find((row) => row.id === params.id)
    if (!task) return notFound(request)
    if (!canSeeTask(user, task)) return forbidden(request)
    if (change && !canEditTask(user, task)) {
      return fail(409, translate(request, { en: 'A closed matter cannot be changed.', ar: 'لا يمكن تعديل ملف مغلق.' }))
    }
    return handler({ task, user, request, params })
  })
}

const answer = (user: DbUser, task: DbTask, status = 200) => {
  persist()
  return HttpResponse.json({ data: toTaskDetail(user, task) }, { status })
}

export const taskHandlers = [
  http.get(url('/tasks'), guarded('tasks.view', ({ request, user }) => {
    const status = new URL(request.url).searchParams.get('status')
    const rows = filtered(user, request).filter((task) => !status || task.status === status).map((task) => toTaskItem(user, task))
    return HttpResponse.json(paginate(request, rows, {
      title: (task) => translate(request, task.title),
      due_on: (task) => (task.status === 'done' ? NO_DATE : (task.due_on ?? NO_DATE)),
      priority: (task) => TASK_PRIORITIES.indexOf(task.priority),
      status: (task) => TASK_STATUSES.indexOf(task.status),
      assignee: (task) => translate(request, task.assignee.name),
    }, 'due_on'))
  })),

  http.get(url('/tasks/board'), guarded('tasks.view', ({ request, user }) => {
    const rows = filtered(user, request).toSorted((a, b) => (a.due_on ?? NO_DATE).localeCompare(b.due_on ?? NO_DATE))
    const data = TASK_STATUSES.map((status): TaskColumn => {
      const column = rows.filter((task) => task.status === status)
      return { status, total: column.length, tasks: column.slice(0, 50).map((task) => toTaskItem(user, task)) }
    })
    return HttpResponse.json({ data })
  })),

  // Who may be given a task on this matter.
  http.get(url('/tasks/assignees'), guarded('tasks.view', ({ request, user }) => {
    const matter = new URL(request.url).searchParams.get('matter')
    const asked = db.matters.find((m) => m.id === matter)
    // Who may see a confidential matter is confidential too.
    if (asked && !canSeeMatter(user, asked)) return forbidden(request)
    const users = db.users.filter((u) => (matter ? canBeAssigned(u.id, matter) : db.matters.some((m) => canBeAssigned(u.id, m.id))))
    return HttpResponse.json({ data: users.map((u) => person(u.id)) })
  })),

  http.post(url('/tasks'), guarded('tasks.manage', async ({ request, user }) => {
    const { errors, values } = readTask(user, await readBody(request))
    if (Object.keys(errors).length > 0) return invalid(request, errors)
    return answer(user, createTask(user, { ...values, checklist: values.checklist.map((item) => item.text) }), 201)
  })),

  http.get(url('/tasks/:id'), withTask(false, ({ task, user }) => HttpResponse.json({ data: toTaskDetail(user, task) }))),

  http.put(url('/tasks/:id'), withTask(true, async ({ task, user, request }) => {
    const { errors, values } = readTask(user, { ...(await readBody(request)), matter_id: task.matter_id })
    if (Object.keys(errors).length > 0) return invalid(request, errors)
    const keep = (old: LocalizedText, next: string) => ([old.en, old.ar].includes(next) ? old : typed(next))
    const reassigned = values.assignee_id !== task.assignee_id
    let last = Math.max(0, ...task.checklist.map((item) => Number(item.id.slice(3))))
    Object.assign(task, {
      title: keep(task.title, values.title),
      description: keep(task.description, values.description),
      assignee_id: values.assignee_id,
      priority: values.priority,
      due_on: values.due_on,
      checklist: values.checklist.map((item) => {
        const old = task.checklist.find((row) => row.id === item.id)
        return { id: old?.id ?? `CI-${++last}`, text: old ? keep(old.text, item.text) : typed(item.text), done: item.done }
      }),
    })
    logTask(user, task, 'updated', 'حُدِّثت')
    if (reassigned) tellAssignee(user, task)
    return answer(user, task)
  })),

  http.post(url('/tasks/:id/status'), withTask(true, async ({ task, user, request }) => {
    const { status } = await readBody(request)
    if (!isOneOf(TASK_STATUSES, status)) return invalid(request, { status: INVALID })
    if (status !== task.status) {
      task.status = status
      task.completed_at = status === 'done' ? nowIso() : null
      if (status === 'done') logTask(user, task, 'completed', 'أُنجزت')
    }
    return answer(user, task)
  })),

  http.post(url('/tasks/:id/checklist/:item'), withTask(true, async ({ task, user, request, params }) => {
    const item = task.checklist.find((row) => row.id === params.item)
    if (!item) return notFound(request)
    item.done = Boolean((await readBody(request)).done)
    return answer(user, task)
  })),

  http.post(url('/tasks/:id/comments'), withTask(true, async ({ task, user, request }) => {
    const comment = text((await readBody(request)).text)
    if (!comment) return invalid(request, { text: REQUIRED })
    task.comments.push({ id: `CM-${task.comments.length + 1}`, text: typed(comment), by: user.id, at: nowIso() })
    return answer(user, task, 201)
  })),

  http.post(url('/tasks/:id/attachments'), withTask(true, async ({ task, user, request }) => {
    const { document_id } = await readBody(request)
    const document = db.documents.find((d) => d.id === document_id)
    if (!document || !canOpenDocument(user, document)) return invalid(request, { document_id: REQUIRED })
    if (document.matter_id !== task.matter_id) {
      return invalid(request, { document_id: { en: 'Choose a document of the same matter.', ar: 'اختر مستندًا من الملف نفسه.' } })
    }
    if (!task.document_ids.includes(document.id)) task.document_ids.push(document.id)
    return answer(user, task, 201)
  })),

  // Takes the document off the task. The document itself stays where it is.
  http.delete(url('/tasks/:id/attachments/:document'), withTask(true, ({ task, params }) => {
    task.document_ids = task.document_ids.filter((id) => id !== params.document)
    persist()
    return new HttpResponse(null, { status: 204 })
  })),
]
