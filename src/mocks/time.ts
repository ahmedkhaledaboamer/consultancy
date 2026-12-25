import type { TaskRef, TimeEntry, Timer, TimeTotals } from '@/features/time/types'
import { canSeeMatter, matterRef, person } from './access'
import { db } from './db'
import { sum, toMoney } from './db/money'
import type { DbMatter, DbUser } from './db/types'
import type { DbTimeEntry, DbTimer } from './db/types-work'
import { standardRate } from './db/rates'
import { can } from './http'
import { nextId } from './ids'
import { timeValue, toDuration } from './lines'
import { canSeeTask } from './tasks'

export const toHours = (minutes: number) => toMoney(Math.round((minutes * 100) / 60))
export const entryValue = (e: DbTimeEntry) => (e.billable ? timeValue(e.minutes, e.hourly_rate) : 0)

/** The one meaning of "unbilled": chargeable work that is not on an issued invoice yet. */
export const isUnbilled = (e: DbTimeEntry) => e.billable && e.status !== 'billed'

/** Consultants see their own time; people who approve or bill see everybody's. */
export const canSeeEntry = (user: DbUser, e: DbTimeEntry) => can(user, 'time.view_all') || e.lawyer_id === user.id

/** An hourly agreement sets the rate. Otherwise it is the person's standard rate. */
export const rateFor = (matter: DbMatter, userId: string) =>
  matter.fee?.type === 'hourly'
    ? { rate: matter.fee.hourly_rate, source: 'agreement' as const }
    : { rate: standardRate(userId), source: 'standard' as const }

/** The invoice, drafts included, that a time entry or expense is on. */
export const invoiceWith = (kind: 'time' | 'expense', sourceId: string, except?: string) =>
  db.invoices.find((i) => !i.cancelled && i.id !== except && i.lines.some((l) => l.kind === kind && l.source_id === sourceId))

/** A confidential task is not named to people who may not see its matter. */
export function taskRef(user: DbUser, taskId: string | null): TaskRef | null {
  const task = db.tasks.find((row) => row.id === taskId)
  if (!task) return null
  const visible = canSeeTask(user, task) || canSeeMatter(user, db.matters.find((m) => m.id === task.matter_id)!)
  return visible ? { id: task.id, title: task.title } : null
}

export const isOpenEntry = (e: DbTimeEntry) => e.status === 'draft' || e.status === 'rejected'

export function toTimeEntry(user: DbUser, e: DbTimeEntry): TimeEntry {
  const matter = db.matters.find((m) => m.id === e.matter_id)!
  const visible = canSeeMatter(user, matter) || e.lawyer_id === user.id
  const mine = e.lawyer_id === user.id && can(user, 'time.record')
  const invoice = invoiceWith('time', e.id)
  return {
    id: e.id,
    matter: matterRef(user, e.matter_id),
    task: taskRef(user, e.task_id),
    user: person(e.lawyer_id),
    date: e.worked_on,
    duration: toDuration(e.minutes),
    hours: toHours(e.minutes),
    description: visible ? e.description : null,
    billable: e.billable,
    rate: toMoney(e.hourly_rate),
    amount: toMoney(entryValue(e)),
    status: e.status,
    rejection: e.rejection && visible ? { ...e.rejection, by: person(e.rejection.by) } : null,
    invoice_id: invoice && can(user, 'billing.view') ? invoice.id : null,
    can: {
      edit: mine && isOpenEntry(e),
      submit: mine && isOpenEntry(e),
      approve: can(user, 'time.approve') && e.status === 'submitted' && e.lawyer_id !== user.id,
    },
  }
}

export function timeTotals(entries: DbTimeEntry[]): TimeTotals {
  const minutes = (rows: DbTimeEntry[]) => toHours(sum(rows.map((e) => e.minutes)))
  const unbilled = entries.filter(isUnbilled)
  return {
    hours: minutes(entries),
    billable_hours: minutes(entries.filter((e) => e.billable)),
    amount: toMoney(sum(entries.map(entryValue))),
    unbilled_hours: minutes(unbilled),
    unbilled_amount: toMoney(sum(unbilled.map(entryValue))),
  }
}

export const secondsOf = (timer: DbTimer) => Math.max(0, Math.floor((Date.now() - Date.parse(timer.started_at)) / 1000))

export const toTimer = (user: DbUser, timer: DbTimer): Timer => ({
  id: timer.id,
  matter: matterRef(user, timer.matter_id),
  task: taskRef(user, timer.task_id),
  description: timer.description,
  billable: timer.billable,
  started_at: timer.started_at,
  elapsed_seconds: secondsOf(timer),
})

/** Turns the running timer into a draft entry. Part of a minute counts as a whole one; 24 hours is the most. */
export function stopTimer(timer: DbTimer): DbTimeEntry {
  const matter = db.matters.find((m) => m.id === timer.matter_id)!
  const entry: DbTimeEntry = {
    id: nextId('TIME-', db.timeEntries),
    matter_id: timer.matter_id,
    lawyer_id: timer.user_id,
    task_id: timer.task_id,
    worked_on: timer.started_at.slice(0, 10),
    minutes: Math.min(1440, Math.max(1, Math.ceil(secondsOf(timer) / 60))),
    hourly_rate: rateFor(matter, timer.user_id).rate,
    description: timer.description,
    billable: timer.billable,
    status: 'draft',
    rejection: null,
  }
  db.timeEntries.push(entry)
  db.timers = db.timers.filter((row) => row.id !== timer.id)
  return entry
}
