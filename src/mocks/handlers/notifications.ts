import { http, HttpResponse } from 'msw'
import { canSeeMatter } from '../access'
import { db, persist } from '../db'
import { deadlineAlerts } from '../deadline-alerts'
import type { DbUser } from '../db/types'
import { hrAlerts } from '../hr-alerts'
import { can, guarded, notFound, url } from '../http'

const visibleTo = (user: DbUser) =>
  [...db.notifications, ...deadlineAlerts(), ...hrAlerts()]
    .filter((n) => can(user, n.permission) && (!n.user_ids || n.user_ids.includes(user.id)))
    .filter((n) => !n.matter_id || canSeeMatter(user, db.matters.find((m) => m.id === n.matter_id)!))
    .toSorted((a, b) => b.created_at.localeCompare(a.created_at))

export const notificationHandlers = [
  http.get(url('/notifications'), guarded(null, ({ user }) => {
    const rows = visibleTo(user)
    return HttpResponse.json({
      data: rows.map(({ id, title, body, url: link, created_at, read_by }) => ({
        id, title, body, url: link, created_at,
        read: read_by.includes(user.id),
      })),
      meta: {
        current_page: 1,
        last_page: 1,
        per_page: 20,
        total: rows.length,
        unread_count: rows.filter((n) => !n.read_by.includes(user.id)).length,
      },
    })
  })),

  http.post(url('/notifications/read-all'), guarded(null, ({ user }) => {
    for (const n of visibleTo(user)) if (!n.read_by.includes(user.id)) n.read_by.push(user.id)
    persist()
    return new HttpResponse(null, { status: 204 })
  })),

  http.post(url('/notifications/:id/read'), guarded(null, ({ user, params, request }) => {
    const row = visibleTo(user).find((n) => n.id === params.id)
    if (!row) return notFound(request)
    if (!row.read_by.includes(user.id)) row.read_by.push(user.id)
    persist()
    return new HttpResponse(null, { status: 204 })
  })),
]
