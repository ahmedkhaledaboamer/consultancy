import { http, HttpResponse } from 'msw'
import { canSeeMatter, matterRef, worksOn } from '../access'
import { billedBetween, invoiceBalance as balance, isIssued, isOverdue } from '../billing'
import { db } from '../db'
import { addDays, daysBetween, today } from '../db/clock'
import { sum, toMoney } from '../db/money'
import type { DbInvoice, DbMatter, DbTimeEntry, DbUser, Fils } from '../db/types'
import { can, guarded, url } from '../http'
import { canSeeEntry, entryValue, isUnbilled, toHours } from '../time'
import { hearingState, toDeadlineListItem, toHearingListItem, visibleDeadlines, visibleHearings } from '../litigation'

const LIST_SIZE = 5

/** Consultants see their own matters; everyone else sees the whole firm. */
const scopeOf = (user: DbUser) => (user.role === 'consultant' ? 'own' : 'firm')
const mattersFor = (user: DbUser) =>
  db.matters.filter((m) => scopeOf(user) === 'firm' || worksOn(user, m))

const isActive = (m: DbMatter) => m.status === 'active'
const byId = <T extends { id: string }>(rows: T[]) => new Map(rows.map((r) => [r.id, r]))

const overdueInvoices = () => db.invoices.filter(isOverdue)
const netShare = (i: DbInvoice, amount: Fils): Fils => Math.round((amount * i.net) / i.total)

const upcomingHearings = (user: DbUser) =>
  visibleHearings(user)
    .filter((h) => hearingState(h) === 'scheduled')
    .toSorted((a, b) => a.starts_at.localeCompare(b.starts_at))

const openDeadlines = (user: DbUser) =>
  visibleDeadlines(user)
    .filter((d) => !d.completed)
    .toSorted((a, b) => a.due_on.localeCompare(b.due_on))
    .map((d) => toDeadlineListItem(user, d))

const unbilledEntries = (user: DbUser): DbTimeEntry[] => {
  const matters = byId(mattersFor(user))
  return db.timeEntries.filter((e) => isUnbilled(e) && canSeeEntry(user, e) && matters.has(e.matter_id))
}

const clientName = (matter: DbMatter) => db.clients.find((c) => c.id === matter.client_id)!.name

export const dashboardHandlers = [
  // A figure is null when the role may not see it.
  http.get(url('/dashboard/summary'), guarded('dashboard.view', ({ user }) => {
    const now = today()
    const month = addDays(now, -30)
    const active = mattersFor(user).filter(isActive)
    const deadlines = openDeadlines(user)
    const unbilled = unbilledEntries(user)
    const overdue = overdueInvoices()
    const current = billedBetween(addDays(month, 1), now)
    const previous = billedBetween(addDays(now, -59), month)
    return HttpResponse.json({
      data: {
        scope: scopeOf(user),
        active_matters: can(user, 'matters.view')
          ? { count: active.length, opened_recently: active.filter((m) => m.opened_on > month).length }
          : null,
        upcoming_hearings: can(user, 'cases.view')
          ? { count: upcomingHearings(user).filter((h) => h.starts_at.slice(0, 10) <= addDays(now, 30)).length }
          : null,
        open_deadlines: can(user, 'deadlines.view')
          ? { count: deadlines.length, critical: deadlines.filter((d) => ['overdue', 'day_1', 'day_3'].includes(d.urgency!)).length }
          : null,
        revenue: can(user, 'billing.view')
          ? {
              amount: toMoney(current),
              change_percent: previous ? (((current - previous) * 100) / previous).toFixed(1) : null,
            }
          : null,
        unbilled_time: can(user, 'time.view')
          ? { hours: toHours(sum(unbilled.map((e) => e.minutes))), amount: toMoney(sum(unbilled.map(entryValue))) }
          : null,
        overdue_invoices: can(user, 'billing.view')
          ? { count: overdue.length, amount: toMoney(sum(overdue.map(balance))) }
          : null,
      },
    })
  })),

  http.get(url('/dashboard/revenue'), guarded('billing.view', () => {
    const [year, month] = today().split('-').map(Number) as [number, number]
    const months = Array.from({ length: 12 }, (_, i) =>
      new Date(Date.UTC(year, month - 12 + i, 1)).toISOString().slice(0, 7),
    )
    const issued = db.invoices.filter(isIssued)
    return HttpResponse.json({
      data: months.map((key) => ({
        month: key,
        billed: toMoney(billedBetween(`${key}-01`, `${key}-31`)),
        collected: toMoney(
          sum(
            issued.flatMap((i) =>
              i.payments.filter((p) => p.paid_on.startsWith(key)).map((p) => netShare(i, p.amount)),
            ),
          ),
        ),
      })),
    })
  })),

  http.get(url('/dashboard/hearings'), guarded('cases.view', ({ user }) =>
    HttpResponse.json({ data: upcomingHearings(user).slice(0, LIST_SIZE).map((h) => toHearingListItem(user, h)) }),
  )),

  http.get(url('/dashboard/deadlines'), guarded('deadlines.view', ({ user }) =>
    HttpResponse.json({ data: openDeadlines(user).slice(0, LIST_SIZE) }),
  )),

  http.get(url('/dashboard/overdue-invoices'), guarded('billing.view', () =>
    HttpResponse.json({
      data: overdueInvoices()
        .toSorted((a, b) => a.due_on.localeCompare(b.due_on))
        .slice(0, LIST_SIZE)
        .map((i) => ({
          id: i.id,
          client: clientName(db.matters.find((m) => m.id === i.matter_id)!),
          due_on: i.due_on,
          days_overdue: daysBetween(i.due_on, today()),
          balance: toMoney(balance(i)),
        })),
    }),
  )),

  http.get(url('/dashboard/unbilled-time'), guarded('time.view', ({ user }) => {
    const entries = unbilledEntries(user)
    const rows = mattersFor(user)
      .map((matter) => {
        const own = entries.filter((e) => e.matter_id === matter.id)
        return { matter, minutes: sum(own.map((e) => e.minutes)), amount: sum(own.map(entryValue)) }
      })
      .filter((r) => r.amount > 0)
      .toSorted((a, b) => b.amount - a.amount)
      .slice(0, LIST_SIZE)
    return HttpResponse.json({
      data: rows.map(({ matter, minutes, amount }) => ({
        matter: matterRef(user, matter.id),
        // The client's name alone would give a confidential matter away.
        client: canSeeMatter(user, matter) ? clientName(matter) : null,
        hours: toHours(minutes),
        amount: toMoney(amount),
      })),
    })
  })),
]
