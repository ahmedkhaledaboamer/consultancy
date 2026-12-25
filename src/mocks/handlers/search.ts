import { http, HttpResponse } from 'msw'
import type { Permission } from '@/lib/permissions'
import type { LocalizedText } from '@/lib/types'
import { canSeeMatter, matterTitle } from '../access'
import { db } from '../db'
import { option } from '../db/court-lists'
import { canOpenDocument } from '../documents'
import { can, guarded, url } from '../http'
import { nameOf } from '../hr'
import { caseNumber, caseOf, caseRef, currentLevel, visibleCases, visibleDeadlines, visibleHearings } from '../litigation'
import { canSeeTask } from '../tasks'
import { normalize } from '../text'

const MAX_PER_TYPE = 5

interface Hit {
  type: 'client' | 'matter' | 'case' | 'hearing' | 'deadline' | 'advocate' | 'invoice' | 'document' | 'task' | 'employee' | 'entry'
  id: string
  reference: string
  title: LocalizedText
  /** Searched as well, but not shown. */
  also?: string
}

export const searchHandlers = [
  http.get(url('/search'), guarded('dashboard.view', ({ request, user }) => {
    const query = normalize(new URL(request.url).searchParams.get('q')?.trim() ?? '')
    if (query.length < 2) return HttpResponse.json({ data: [] })

    const matters = db.matters.filter((m) => canSeeMatter(user, m))
    const title = (matterId: string) => matterTitle(db.matters.find((m) => m.id === matterId)!)
    const client = (matterId: string) => {
      const matter = db.matters.find((m) => m.id === matterId)!
      return db.clients.find((c) => c.id === matter.client_id)!.name
    }
    const sources: [Permission, Hit[]][] = [
      ['clients.view', db.clients.map((c) => ({ type: 'client', id: c.id, reference: c.id, title: c.name }))],
      ['matters.view', matters.map((m) => ({ type: 'matter', id: m.id, reference: m.id, title: matterTitle(m) }))],
      ['cases.view', visibleCases(user).map((c) => ({
        type: 'case', id: c.id, reference: caseNumber(currentLevel(c)) ?? c.id, title: title(c.matter_id),
        also: c.levels.map(caseNumber).join(' '),
      }))],
      ['cases.view', visibleHearings(user).map((h) => ({
        type: 'hearing', id: h.id, reference: h.starts_at.slice(0, 10), title: option('hearing_types', h.type_id).name,
        also: `${h.id} ${caseRef(caseOf(h)).case_number ?? ''} ${Object.values(title(caseOf(h).matter_id)).join(' ')}`,
      }))],
      ['deadlines.view', visibleDeadlines(user).map((d) => ({ type: 'deadline', id: d.id, reference: d.id, title: d.title }))],
      ['advocates.view', db.advocates.map((a) => ({
        type: 'advocate', id: a.id, reference: a.id, title: a.name, also: `${a.firm.en} ${a.firm.ar}`,
      }))],
      ['billing.view', db.invoices.map((i) => ({ type: 'invoice', id: i.id, reference: i.id, title: client(i.matter_id) }))],
      ['documents.view', db.documents.filter((d) => canOpenDocument(user, d) && !d.archived).map((d) => ({ type: 'document', id: d.id, reference: d.id, title: d.title }))],
      ['tasks.view', db.tasks.filter((task) => canSeeTask(user, task)).map((task) => ({ type: 'task', id: task.id, reference: task.id, title: task.title }))],
      ['hr.view', db.employees.map((e) => ({ type: 'employee', id: e.id, reference: e.id, title: nameOf(e) }))],
      ['accounting.view', db.journal.map((e) => ({ type: 'entry', id: e.id, reference: e.id, title: e.description, also: e.reference }))],
    ]
    const data = sources
      .filter(([permission]) => can(user, permission))
      .flatMap(([, hits]) =>
        hits
          .filter((h) => normalize(`${h.reference} ${h.title.en} ${h.title.ar} ${h.also ?? ''}`).includes(query))
          .slice(0, MAX_PER_TYPE)
          .map(({ type, id, reference, title: name }) => ({ type, id, reference, title: name })),
      )
    return HttpResponse.json({ data })
  })),
]
