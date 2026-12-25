import { db } from './db'
import { addDays } from './db/clock'
import type { DbNotification } from './db/types'
import { DOCUMENT_NAMES, expiryOf, findEmployee, hasLeft, nameOf } from './hr'

const STEPS = [7, 30, 60]

/** Papers of employees that end soon, for the people who manage them. In-app only, and never with a number. */
export const hrAlerts = (): DbNotification[] =>
  db.employeeDocuments.filter((d) => !hasLeft(findEmployee(d.employee_id)!)).flatMap((d): DbNotification[] => {
    const { days_remaining: days } = expiryOf(d)
    const step = days < 0 ? 'expired' : STEPS.find((limit) => days <= limit)
    if (step === undefined) return []
    const id = `alert-${d.id}-${d.expires_on}-${step}`
    const name = nameOf(findEmployee(d.employee_id)!)
    const type = DOCUMENT_NAMES[d.type]
    return [{
      id, permission: 'hr.manage', url: `/hr/employees/${d.employee_id}?tab=documents`,
      title: step === 'expired'
        ? { en: 'Employee document expired', ar: 'انتهت صلاحية مستند موظف' }
        : { en: `Employee document ends within ${step} days`, ar: `تنتهي صلاحية مستند موظف خلال ${step === 7 ? '7 أيام' : `${step} يومًا`}` },
      body: { en: `${type.en}, ${name.en}`, ar: `${type.ar}، ${name.ar}` },
      created_at: `${step === 'expired' ? addDays(d.expires_on, 1) : addDays(d.expires_on, -step)}T07:15:00+04:00`,
      read_by: (db.alertReads[id] ??= []),
    }]
  })
