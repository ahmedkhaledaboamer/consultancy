import { CLOSED_MATTER, HIDDEN_ROWS, KEPT_TEXT, REQUIRED, SEARCH } from '../text'
import type { ContractModule } from '../types'

const VISIBLE =
  'The matter must be visible to the user. Without `tasks.view_all` the task must also be given to them, made by them, or on a matter they lead. Otherwise 403.'
const FILTERS = {
  search: `${SEARCH} Looks in the reference, title and client.`, matter: 'A matter id.', assignee: 'A user id.', priority: 'TaskPriority|A priority.',
  due: '`overdue`, `today` or `later`.', mine: '`1` for tasks given to the user.',
}
const FIELDS = {
  title: REQUIRED, matter_id: 'Required, a visible matter that is not closed. It cannot change later.',
  assignee_id: 'Required, a user with `tasks.manage` who can see the matter.', priority: 'One of the priorities.', due_on: 'Empty or `YYYY-MM-DD`.',
}
const CHANGED = { 409: CLOSED_MATTER }

export const tasks: ContractModule = {
  name: 'tasks',
  title: 'Tasks',
  description: 'Work to do on a matter, with a checklist, comments and documents.',
  sources: ['src/features/tasks/types.ts', 'src/lib/types.ts', 'contract/wire/tasks.ts'],
  operations: [
    {
      id: 'listTasks', method: 'get', path: '/tasks', service: ['tasksApi.list'], access: 'tasks.view', matter: HIDDEN_ROWS,
      summary: 'Tasks, with search and filters.',
      query: { ...FILTERS, status: 'TaskStatus|A task status.' },
      ok: { status: 200, page: 'TaskItem', sort: ['title', 'due_on', 'priority', 'status', 'assignee'], defaultSort: 'due_on' },
    },
    {
      id: 'getTaskBoard', method: 'get', path: '/tasks/board', service: ['tasksApi.board'], access: 'tasks.view', matter: HIDDEN_ROWS,
      summary: 'The same tasks in one column for each status.',
      query: FILTERS,
      ok: { status: 200, list: 'TaskColumn' },
      rules: ['A column carries at most 50 tasks. `total` is the full number.'],
    },
    {
      id: 'listTaskAssignees', method: 'get', path: '/tasks/assignees', service: ['tasksApi.assignees'], access: 'tasks.view',
      matter: 'With `matter`: it must be visible to the user. Otherwise 403.',
      summary: 'Who can be given a task.',
      query: { matter: 'A matter id. Without it: everybody who can be given a task on any matter.' },
      ok: { status: 200, list: 'Person' },
    },
    {
      id: 'createTask', method: 'post', path: '/tasks', service: ['tasksApi.create'], access: 'tasks.manage',
      summary: 'Adds a task.',
      body: 'TaskInput', validation: FIELDS,
      ok: { status: 201, one: 'TaskDetail' },
      effects: ['Notifies the assignee, unless they made the task themselves.'],
      audit: 'Task {id} created',
    },
    {
      id: 'getTask', method: 'get', path: '/tasks/{id}', service: ['tasksApi.get'], access: 'tasks.view', matter: VISIBLE,
      summary: 'One task.',
      ok: { status: 200, one: 'TaskDetail' },
    },
    {
      id: 'updateTask', method: 'put', path: '/tasks/{id}', service: ['tasksApi.update'], access: 'tasks.manage', matter: VISIBLE,
      summary: 'Changes a task and its checklist.',
      body: 'TaskInput', validation: FIELDS, errors: CHANGED,
      ok: { status: 200, one: 'TaskDetail' },
      rules: ['`matter_id` is ignored.', 'A checklist item with an `id` keeps it. An item that is missing is removed.', KEPT_TEXT],
      effects: ['Notifies a new assignee.'],
      audit: 'Task {id} updated',
    },
    {
      id: 'changeTaskStatus', method: 'post', path: '/tasks/{id}/status', service: ['tasksApi.changeStatus'], access: 'tasks.manage', matter: VISIBLE,
      summary: 'Moves a task to any other status.',
      body: 'TaskStatusRequest', validation: { status: 'One of the task statuses.' }, errors: CHANGED,
      ok: { status: 200, one: 'TaskDetail' },
      audit: 'Task {id} completed (only for the status `done`)',
    },
    {
      id: 'checkTaskItem', method: 'post', path: '/tasks/{id}/checklist/{item}', service: ['tasksApi.check'], access: 'tasks.manage', matter: VISIBLE,
      summary: 'Ticks an item of the checklist, or takes the tick away.',
      body: 'ChecklistRequest', errors: CHANGED,
      ok: { status: 200, one: 'TaskDetail' },
      audit: null,
    },
    {
      id: 'commentOnTask', method: 'post', path: '/tasks/{id}/comments', service: ['tasksApi.comment'], access: 'tasks.manage', matter: VISIBLE,
      summary: 'Adds a comment.',
      body: 'CommentRequest', validation: { text: REQUIRED }, errors: CHANGED,
      ok: { status: 201, one: 'TaskDetail' },
      audit: null,
    },
    {
      id: 'attachTaskDocument', method: 'post', path: '/tasks/{id}/attachments', service: ['tasksApi.attach'], access: 'tasks.manage', matter: VISIBLE,
      summary: 'Attaches a document of the same matter.',
      body: 'AttachmentRequest', validation: { document_id: 'Required, a document of the matter of the task that the user may open.' }, errors: CHANGED,
      ok: { status: 201, one: 'TaskDetail' },
      audit: null,
    },
    {
      id: 'detachTaskDocument', method: 'delete', path: '/tasks/{id}/attachments/{document}', service: ['tasksApi.detach'], access: 'tasks.manage', matter: VISIBLE,
      summary: 'Takes a document off the task. The document itself stays.',
      errors: CHANGED,
      ok: { status: 204 },
      audit: null,
    },
  ],
}
