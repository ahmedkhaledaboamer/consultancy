import { HttpResponse } from 'msw'
import type { Permission } from '@/lib/permissions'
import { db, persist } from './db'
import { fail, guarded, translate } from './http'

type Handler = Parameters<typeof guarded>[1]
const running = new Set<string>()

/**
 * A guarded handler for actions that move money. The client sends an Idempotency-Key with every attempt,
 * so a repeated request gets the first answer again instead of happening twice.
 */
export function financial(permission: Permission, handler: Handler) {
  return guarded(permission, async (info) => {
    const { request, user } = info
    const header = request.headers.get('Idempotency-Key')
    const key = header && `${user.id} ${new URL(request.url).pathname} ${header}`
    if (!key) return handler(info)
    const earlier = db.idempotency[key]
    if (earlier) return HttpResponse.json(earlier.body as object, { status: earlier.status })
    if (running.has(key)) {
      return fail(409, translate(request, { en: 'This request is already being processed.', ar: 'هذا الطلب قيد المعالجة بالفعل.' }))
    }
    running.add(key)
    try {
      const response = await handler(info)
      if (response.ok) {
        db.idempotency[key] = { status: response.status, body: await response.clone().json() }
        persist()
      }
      return response
    } finally {
      running.delete(key)
    }
  })
}
