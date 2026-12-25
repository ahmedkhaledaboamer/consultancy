import { api, type Paginated } from '@/lib/api-client'
import type { IsoDateTime, LocalizedText } from '@/lib/types'

export interface AppNotification {
  id: string
  title: LocalizedText
  body: LocalizedText
  url: string
  created_at: IsoDateTime
  read: boolean
}

export type NotificationList = Paginated<AppNotification, { unread_count: number }>

export const notificationsApi = {
  list: (signal?: AbortSignal) => api.get<NotificationList>('/notifications', { signal }),
  markRead: (id: string) => api.post<void>(`/notifications/${id}/read`),
  markAllRead: () => api.post<void>('/notifications/read-all'),
}
