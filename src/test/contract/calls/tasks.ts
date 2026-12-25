import { as, send } from '../harness'

const task = {
  title: 'Sample task', description: 'Read the file', matter_id: 'MAT-2025-005', assignee_id: 'usr_003', priority: 'high', due_on: '2030-01-15',
  checklist: [{ text: 'First step', done: false }],
}

export default async function tasks() {
  await send('listTasks', { query: { search: 'draft', matter: 'MAT-2025-005', status: 'todo', priority: 'high', sort: '-due_on' } })
  await send('listTasks', { query: { assignee: 'usr_003', due: 'later', mine: '1', per_page: 100 } })
  await send('getTaskBoard', { query: { assignee: 'usr_003' } })
  await send('listTaskAssignees')
  await send('listTaskAssignees', { query: { matter: 'MAT-2026-033' } })
  const { id, checklist } = await send<{ id: string; checklist: { id: string }[] }>('createTask', { body: task })
  await send('updateTask', { path: { id }, body: { ...task, checklist: [...checklist.map((item) => ({ ...item, text: 'First step' })), { text: 'Second step', done: false }] }, status: 200 })
  await send('updateTask', { path: { id }, body: { ...task, title: '' }, status: 422 })
  await send('checkTaskItem', { path: { id, item: checklist[0]!.id }, body: { done: true } })
  await send('commentOnTask', { path: { id }, body: { text: 'Done with the first part' } })
  await send('commentOnTask', { path: { id }, body: { text: '' }, status: 422 })
  await send('attachTaskDocument', { path: { id }, body: { document_id: 'DOC-0006' } })
  await send('attachTaskDocument', { path: { id }, body: { document_id: 'DOC-0010' }, status: 422 })
  await send('detachTaskDocument', { path: { id, document: 'DOC-0006' } })
  await send('changeTaskStatus', { path: { id }, body: { status: 'done' } })
  await send('changeTaskStatus', { path: { id }, body: { status: 'later' }, status: 422 })
  await send('getTask', { path: { id } })

  // With the matter closed, nothing on it can change.
  const checklistOfMatter = ['work', 'documents', 'invoices', 'funds', 'client']
  await send('changeMatterStatus', { path: { id: 'MAT-2025-005' }, body: { status: 'closed', checklist: checklistOfMatter, note: 'Everything is finished' } })
  await send('updateTask', { path: { id }, body: task, status: 409 })
  await send('changeTaskStatus', { path: { id }, body: { status: 'todo' }, status: 409 })
  await send('checkTaskItem', { path: { id, item: checklist[0]!.id }, body: { done: false }, status: 409 })
  await send('commentOnTask', { path: { id }, body: { text: 'Late' }, status: 409 })
  await send('attachTaskDocument', { path: { id }, body: { document_id: 'DOC-0006' }, status: 409 })
  await send('detachTaskDocument', { path: { id, document: 'DOC-0006' }, status: 409 })

  as('consultant')
  await send('listTasks', { query: { per_page: 100 } })
  await send('listTaskAssignees', { query: { matter: 'MAT-2026-033' }, status: 403 })
  await send('getTask', { path: { id: 'TSK-0002' }, status: 403 })
}
