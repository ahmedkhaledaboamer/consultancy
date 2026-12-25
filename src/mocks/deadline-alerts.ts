import { canSeeMatter } from './access'
import { db } from './db'
import { addDays, daysBetween, today } from './db/clock'
import type { DbDeadline } from './db/litigation-types'
import type { DbNotification } from './db/types'
import { caseNumber, caseOf, currentLevel, matterOf } from './litigation'

/** Days before the due date on which the responsible person is reminded. */
const ALERT_DAYS = [1, 3, 7, 14]

const ltr = (value: string) => `\u2066${value}\u2069`

function alertFor(row: DbDeadline): DbNotification[] {
  const days = daysBetween(today(), row.due_on)
  const step = days < 0 ? 'overdue' : ALERT_DAYS.find((limit) => days <= limit)
  if (step === undefined) return []

  const number = caseNumber(currentLevel(caseOf(row)))
  const unverified = !row.verified
  const alert = (kind: string, user_ids: string[], title: DbNotification['title']): DbNotification => {
    // Moving the date starts a new series of alerts, so the date is part of the id.
    const id = `alert-${row.id}-${row.due_on}-${kind}`
    return {
      id,
      permission: 'deadlines.view',
      matter_id: row.matter_id,
      user_ids,
      title,
      body: {
        en: `${row.title.en}${number ? `, case ${number}` : ''}${unverified ? '. Not verified yet.' : ''}`,
        ar: `${row.title.ar}${number ? `، القضية ${ltr(number)}` : ''}${unverified ? '. لم يُتحقق منه بعد.' : ''}`,
      },
      url: `/deadlines/${row.id}`,
      // The day the step began. A deadline added later than that is announced today.
      created_at: `${step === 'overdue' ? addDays(row.due_on, 1) : addDays(row.due_on, -step)}T07:30:00+04:00`,
      read_by: (db.alertReads[id] ??= []),
    }
  }

  if (step !== 'overdue') {
    return [alert(String(step), [row.responsible_id], {
      en: days === 0 ? 'Deadline today' : days === 1 ? 'Deadline tomorrow' : `Deadline in ${days} days`,
      ar: days === 0 ? 'موعد قانوني اليوم' : days === 1 ? 'موعد قانوني غدًا' : days === 2 ? 'موعد قانوني بعد يومين' : days <= 10 ? `موعد قانوني بعد ${days} أيام` : `موعد قانوني بعد ${days} يومًا`,
    })]
  }
  const partners = db.users.filter((u) => u.role === 'partner' && canSeeMatter(u, matterOf(row))).map((u) => u.id)
  return [
    alert('overdue', [row.responsible_id], { en: 'Deadline overdue', ar: 'موعد قانوني متأخر' }),
    alert('escalated', partners.filter((id) => id !== row.responsible_id), {
      en: 'Escalated: deadline overdue', ar: 'تصعيد: موعد قانوني متأخر',
    }),
  ].filter((n) => n.user_ids!.length > 0)
}

/** In-app alerts only. They follow the deadlines, so completing or moving one updates them at once. */
export const deadlineAlerts = (): DbNotification[] => db.deadlines.filter((row) => !row.completed).flatMap(alertFor)
