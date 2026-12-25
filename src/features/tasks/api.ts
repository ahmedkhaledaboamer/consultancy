import { api, type Paginated, type Resource } from '@/lib/api-client'
import type { Person } from '@/lib/types'
import type { TaskColumn, TaskDetail, TaskFilters, TaskInput, TaskItem, TaskStatus } from './types'

const detail = async (answer: Promise<Resource<TaskDetail>>) => (await answer).data

export const tasksApi = {
  list: (filters: TaskFilters, signal?: AbortSignal) => api.get<Paginated<TaskItem>>('/tasks', { params: { ...filters }, signal }),
  board: async (filters: TaskFilters, signal?: AbortSignal) =>
    (await api.get<Resource<TaskColumn[]>>('/tasks/board', { params: { ...filters }, signal })).data,
  assignees: async (matter: string, signal?: AbortSignal) =>
    (await api.get<Resource<Person[]>>('/tasks/assignees', { params: { matter }, signal })).data,
  get: (id: string, signal?: AbortSignal) => detail(api.get(`/tasks/${id}`, { signal })),
  create: (input: TaskInput) => detail(api.post('/tasks', input)),
  update: (id: string, input: TaskInput) => detail(api.put(`/tasks/${id}`, input)),
  changeStatus: (id: string, status: TaskStatus) => detail(api.post(`/tasks/${id}/status`, { status })),
  check: (id: string, item: string, done: boolean) => detail(api.post(`/tasks/${id}/checklist/${item}`, { done })),
  comment: (id: string, text: string) => detail(api.post(`/tasks/${id}/comments`, { text })),
  attach: (id: string, document_id: string) => detail(api.post(`/tasks/${id}/attachments`, { document_id })),
  detach: (id: string, document: string) => api.delete<void>(`/tasks/${id}/attachments/${document}`),
}
