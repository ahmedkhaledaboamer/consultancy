import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApiMutation, useRefreshData } from '@/lib/use-api-mutation'
import { tasksApi } from './api'
import type { TaskColumn, TaskFilters, TaskInput, TaskStatus } from './types'

const boardKey = ['tasks', 'board'] as const

export const useTasks = (filters: TaskFilters, enabled = true) =>
  useQuery({
    queryKey: ['tasks', 'list', filters],
    queryFn: ({ signal }) => tasksApi.list(filters, signal),
    placeholderData: keepPreviousData,
    enabled,
  })

export const useTaskBoard = (filters: TaskFilters) =>
  useQuery({
    queryKey: [...boardKey, filters],
    queryFn: ({ signal }) => tasksApi.board(filters, signal),
    placeholderData: keepPreviousData,
  })

export const useTask = (id: string) =>
  useQuery({ queryKey: ['tasks', 'detail', id], queryFn: ({ signal }) => tasksApi.get(id, signal) })

/** Everybody who can have tasks, or only the people who may work on one matter. */
export const useAssignees = (matter = '') =>
  useQuery({ queryKey: ['tasks', 'assignees', matter], queryFn: ({ signal }) => tasksApi.assignees(matter, signal) })

export const useSaveTask = (id?: string) =>
  useApiMutation((input: TaskInput) => (id ? tasksApi.update(id, input) : tasksApi.create(input)))
export const useCheckItem = (id: string) =>
  useApiMutation(({ item, done }: { item: string; done: boolean }) => tasksApi.check(id, item, done))
export const useAddComment = (id: string) => useApiMutation((text: string) => tasksApi.comment(id, text))
export const useAttachDocument = (id: string) => useApiMutation((document: string) => tasksApi.attach(id, document))
export const useDetachDocument = (id: string) => useApiMutation((document: string) => tasksApi.detach(id, document))

function moveCard(columns: TaskColumn[], id: string, status: TaskStatus): TaskColumn[] {
  const card = columns.flatMap((column) => column.tasks).find((task) => task.id === id)
  if (!card || card.status === status) return columns
  return columns.map((column) => {
    if (column.status === card.status) return { ...column, total: column.total - 1, tasks: column.tasks.filter((task) => task.id !== id) }
    if (column.status === status) return { ...column, total: column.total + 1, tasks: [{ ...card, status }, ...column.tasks] }
    return column
  })
}

/** Moves the card on the board straight away and puts it back when the API refuses. */
export function useChangeTaskStatus() {
  const client = useQueryClient()
  const refresh = useRefreshData()
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: TaskStatus }) => tasksApi.changeStatus(id, status),
    onMutate: async ({ id, status }) => {
      await client.cancelQueries({ queryKey: boardKey })
      const before = client.getQueriesData<TaskColumn[]>({ queryKey: boardKey })
      client.setQueriesData<TaskColumn[]>({ queryKey: boardKey }, (columns) => columns && moveCard(columns, id, status))
      return { before }
    },
    onError: (_error, _input, context) => {
      for (const [key, columns] of context?.before ?? []) client.setQueryData(key, columns)
    },
    onSuccess: () => refresh(),
  })
}
