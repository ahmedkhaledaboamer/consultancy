import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { notificationsApi } from './api'

const key = ['notifications']

export const useNotifications = () =>
  useQuery({ queryKey: key, queryFn: ({ signal }) => notificationsApi.list(signal), refetchInterval: 60_000 })

export function useMarkRead() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => notificationsApi.markRead(id),
    onSettled: () => client.invalidateQueries({ queryKey: key }),
  })
}

export function useMarkAllRead() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: notificationsApi.markAllRead,
    onSettled: () => client.invalidateQueries({ queryKey: key }),
  })
}
