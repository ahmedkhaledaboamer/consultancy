import { http, HttpResponse } from 'msw'
import { ROLES } from '@/lib/permissions'
import { db, persist, session } from '../db'
import type { DbUser } from '../db/types'
import { guarded, invalid, readBody, REQUIRED, url } from '../http'
import { rolePermissions } from '../permissions'

const PASSWORD = 'password'
const CODE = '123456'
const CHALLENGE_PREFIX = 'challenge_'

const toUser = ({ id, name, title, email, role }: DbUser) => ({
  id, name, title, email, role,
  permissions: rolePermissions[role],
})

export const authHandlers = [
  http.get('*/sanctum/csrf-cookie', () => new HttpResponse(null, { status: 204 })),

  http.post(url('/auth/login'), async ({ request }) => {
    const { email, password } = await readBody(request)
    if (!email) return invalid(request, { email: REQUIRED })
    if (!password) return invalid(request, { password: REQUIRED })
    const user = db.users.find((u) => u.email === String(email).trim().toLowerCase() && !u.disabled)
    if (!user || password !== PASSWORD) {
      return invalid(request, {
        email: { en: 'The email or password is incorrect.', ar: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.' },
      })
    }
    return HttpResponse.json({
      data: { two_factor_required: true, challenge_token: CHALLENGE_PREFIX + user.id },
    })
  }),

  http.post(url('/auth/two-factor'), async ({ request }) => {
    const { challenge_token, code } = await readBody(request)
    const user = db.users.find((u) => CHALLENGE_PREFIX + u.id === challenge_token && !u.disabled)
    if (!user || code !== CODE) {
      return invalid(request, {
        code: { en: 'The code is incorrect or has expired.', ar: 'الرمز غير صحيح أو انتهت صلاحيته.' },
      })
    }
    session.start(user.id)
    if (user.invited_on) {
      user.invited_on = null
      persist()
    }
    return HttpResponse.json({ data: toUser(user) })
  }),

  // The same answer whether or not the account exists, so emails cannot be probed.
  http.post(url('/auth/forgot-password'), async ({ request }) => {
    const { email } = await readBody(request)
    if (!email) return invalid(request, { email: REQUIRED })
    const arabic = request.headers.get('Accept-Language')?.startsWith('ar')
    return HttpResponse.json({
      message: arabic
        ? 'إذا كان هذا البريد مسجلًا لدينا، فستصلك رسالة تتضمن رابط إعادة التعيين.'
        : 'If that email is registered, a reset link is on its way.',
    })
  }),

  http.get(url('/auth/me'), guarded(null, ({ user }) => HttpResponse.json({ data: toUser(user) }))),

  http.post(url('/auth/logout'), () => {
    session.end()
    return new HttpResponse(null, { status: 204 })
  }),

  // Demo only. This endpoint must not exist in the real API.
  http.post(url('/demo/switch-role'), guarded(null, async ({ request }) => {
    const { role } = await readBody(request)
    // Somebody else with the role stands in when the demo account was changed or deactivated.
    const active = db.users.filter((u) => u.role === role && !u.disabled)
    const next = active.find((u) => u.demo) ?? active[0]
    if (!next || !ROLES.includes(next.role)) {
      return invalid(request, { role: { en: 'Unknown role.', ar: 'دور غير معروف.' } })
    }
    session.start(next.id)
    return HttpResponse.json({ data: toUser(next) })
  })),
]
