import { as, send } from '../harness'

/** Search and notifications. */
export default async function others() {
  await send('search', { query: { q: 'al' } })
  await send('search', { query: { q: 'x' } })
  for (const q of ['layla', 'JE-0001']) {
    if ((await send<unknown[]>('search', { query: { q } })).length === 0) throw new Error(`Nothing found for "${q}".`)
  }
  const [first] = await send<{ id: string }[]>('listNotifications')
  await send('markNotificationRead', { path: { id: first!.id } })
  await send('markAllNotificationsRead')
  for (const role of ['admin', 'consultant', 'accountant', 'hr'] as const) {
    as(role)
    await send('listNotifications')
    await send('search', { query: { q: '20' } })
  }
}
