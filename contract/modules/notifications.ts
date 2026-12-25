import type { ContractModule } from '../types'

const VISIBLE = 'A notification about a matter is only shown while the user may see that matter and has the permission it belongs to.'

export const notifications: ContractModule = {
  name: 'notifications',
  title: 'Notifications',
  description: 'Messages inside the application, with the alerts for deadlines and for papers of employees. When each one is sent is written in BACKEND-HANDOFF.md.',
  sources: ['src/features/notifications/api.ts', 'contract/wire/notifications.ts'],
  operations: [
    {
      id: 'listNotifications', method: 'get', path: '/notifications', service: ['notificationsApi.list'], access: null, matter: VISIBLE,
      summary: 'The notifications of the user, newest first.',
      ok: { status: 200, page: 'AppNotification', sort: [], defaultSort: '', meta: 'NotificationListMeta' },
      rules: ['The mock sends all of them as one page and ignores `page` and `per_page`. The backend should really paginate.', '`url` is an address inside the application.'],
    },
    {
      id: 'markNotificationRead', method: 'post', path: '/notifications/{id}/read', service: ['notificationsApi.markRead'], access: null, matter: `${VISIBLE} Otherwise 404.`,
      summary: 'Marks one as read.',
      ok: { status: 204 },
      audit: null,
    },
    {
      id: 'markAllNotificationsRead', method: 'post', path: '/notifications/read-all', service: ['notificationsApi.markAllRead'], access: null,
      summary: 'Marks all as read.',
      ok: { status: 204 },
      audit: null,
    },
  ],
}
