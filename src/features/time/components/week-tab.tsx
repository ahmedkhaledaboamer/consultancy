import { ChevronLeftIcon, ChevronRightIcon, PlusIcon, SendIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { ActionDialog } from '@/components/common/action-dialog'
import { MatterName } from '@/components/common/matter-link'
import { Ref } from '@/components/common/money'
import { EmptyState, QueryView } from '@/components/common/states'
import { RowsSkeleton } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { useFormat } from '@/lib/use-format'
import { cn } from '@/lib/utils'
import { useSubmitTime, useWeek } from '../hooks'
import type { WeekView } from '../types'
import { EntryForm, type NewEntry } from './entry-form'
import { EntryActions, EntryWork, TimeStatusBadge } from './entry-parts'

export function WeekTab() {
  const { t } = useTranslation('time')
  const format = useFormat()
  const [params, setParams] = useSearchParams()
  const query = useWeek(params.get('week') ?? '')
  const submit = useSubmitTime()
  const [adding, setAdding] = useState<NewEntry>()
  const [submitting, setSubmitting] = useState(false)
  const [day, setDay] = useState<{ row: string; date: string }>()
  const go = (week?: string) =>
    setParams((current) => {
      if (week) current.set('week', week)
      else current.delete('week')
      return current
    })
  return (
    <section aria-label={t('tabs.week')} className="min-w-0 rounded-lg border bg-card">
      <QueryView query={query} skeleton={<div className="pt-4"><RowsSkeleton /></div>}>
        {(week) => {
          const drafts = week.draft_ids.length
          const row = week.rows.find((candidate) => candidate.key === day?.row)
          const cell = row?.cells.find((candidate) => candidate.date === day?.date)
          return (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b p-3">
                <div className="flex items-center gap-1.5">
                  <Button variant="outline" size="icon" disabled={query.isPlaceholderData} aria-label={t('week.previous')} onClick={() => go(week.previous)}><ChevronLeftIcon className="rtl:-scale-x-100" /></Button>
                  <Button variant="outline" size="icon" disabled={query.isPlaceholderData} aria-label={t('week.next')} onClick={() => go(week.next)}><ChevronRightIcon className="rtl:-scale-x-100" /></Button>
                  <h2 className="px-1 font-semibold">{t('week.title', { date: format.date(week.start) })}</h2>
                  {!week.days.some((d) => d.is_today) && <Button variant="ghost" size="sm" onClick={() => go()}>{t('week.today')}</Button>}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" onClick={() => setAdding({})}><PlusIcon />{t('entry.add')}</Button>
                  {drafts > 0 && (
                    <Button onClick={() => setSubmitting(true)}><SendIcon className="rtl:-scale-x-100" />{t('week.submit', { count: drafts })}</Button>
                  )}
                </div>
              </div>
              {week.rows.length === 0 ? (
                <EmptyState title={t('week.empty')} className="py-12" />
              ) : (
                <WeekGrid
                  week={week}
                  busy={query.isPlaceholderData}
                  onAdd={setAdding}
                  onOpen={(key, date) => setDay({ row: key, date })}
                />
              )}
              {submitting && (
                <ActionDialog
                  title={t('week.submitTitle')}
                  description={t('week.submitDescription')}
                  confirm={t('week.submit', { count: drafts })}
                  onConfirm={async () => {
                    const { count } = await submit.mutateAsync(week.draft_ids)
                    toast.success(t('week.submitted', { count }))
                  }}
                  onClose={() => setSubmitting(false)}
                />
              )}
              {row && cell && cell.entries.length > 0 && (
                <Dialog open onOpenChange={(open) => !open && setDay(undefined)}>
                  <DialogContent aria-describedby={undefined} className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-lg">
                    <DialogTitle className="pe-8">{t('week.dayTitle', { date: format.date(cell.date) })}</DialogTitle>
                    <p className="-mt-2 text-sm text-muted-foreground"><MatterName matter={row.matter} /></p>
                    <ul className="divide-y rounded-lg border text-sm">
                      {cell.entries.map((entry) => (
                        <li key={entry.id} className="flex items-start gap-3 p-3">
                          <span className="font-semibold tabular-nums"><Ref>{entry.duration}</Ref></span>
                          <span className="grid min-w-0 flex-1 gap-1"><EntryWork entry={entry} /><span><TimeStatusBadge status={entry.status} /></span></span>
                          <EntryActions entry={entry} />
                        </li>
                      ))}
                    </ul>
                    {!row.matter.restricted && (
                      <Button
                        variant="outline"
                        onClick={() => {
                          setDay(undefined)
                          setAdding({ matter_id: row.matter.id!, task_id: row.task?.id, date: cell.date })
                        }}
                      >
                        <PlusIcon />{t('entry.add')}
                      </Button>
                    )}
                  </DialogContent>
                </Dialog>
              )}
            </>
          )
        }}
      </QueryView>
      {adding && <EntryForm initial={adding} onClose={() => setAdding(undefined)} />}
    </section>
  )
}

function WeekGrid({
  week, busy, onAdd, onOpen,
}: {
  week: WeekView
  busy: boolean
  onAdd: (entry: NewEntry) => void
  onOpen: (row: string, date: string) => void
}) {
  const { t } = useTranslation('time')
  const format = useFormat()
  const title = (row: WeekView['rows'][number]) => (row.matter.restricted ? '' : format.text(row.matter.title))
  const cellClass = 'border-b border-e px-1 py-1 text-center'
  return (
    <div
      role="region"
      aria-label={t('week.scroll')}
      // Seven days do not fit on a phone, so the grid scrolls inside its own box and must be reachable by keyboard.
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={0}
      className={cn('overflow-x-auto outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset', busy && 'opacity-60')}
    >
      <table className="w-full min-w-[46rem] table-fixed border-separate border-spacing-0 text-sm">
        <thead>
          <tr>
            <th scope="col" className="sticky start-0 z-10 w-40 border-e border-b bg-card px-3 py-2 text-start font-medium text-muted-foreground sm:w-64">{t('fields.matter')}</th>
            {week.days.map((day) => (
              <th key={day.date} scope="col" aria-current={day.is_today ? 'date' : undefined} className={cn('border-e border-b px-1 py-2 font-medium', day.is_today ? 'bg-accent' : 'text-muted-foreground')}>
                {format.weekday(day.date)}
              </th>
            ))}
            <th scope="col" className="border-b px-3 py-2 text-end font-medium text-muted-foreground">{t('week.total')}</th>
          </tr>
        </thead>
        <tbody>
          {week.rows.map((row) => (
            <tr key={row.key}>
              <th scope="row" className="sticky start-0 z-10 border-e border-b bg-card px-3 py-2 text-start font-normal">
                <span className="block font-medium"><MatterName matter={row.matter} /></span>
                <span className="text-muted-foreground">{row.task ? format.text(row.task.title) : t('fields.noTask')}</span>
              </th>
              {row.cells.map((cell, index) => (
                <td key={cell.date} className={cn(cellClass, week.days[index]!.is_today && 'bg-accent/50')}>
                  {cell.duration ? (
                    <button
                      type="button"
                      aria-label={t('week.cell', { matter: title(row), date: format.date(cell.date), duration: cell.duration })}
                      onClick={() => onOpen(row.key, cell.date)}
                      className="h-9 w-full rounded-md font-medium tabular-nums outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Ref>{cell.duration}</Ref>
                    </button>
                  ) : row.matter.restricted ? null : (
                    <button
                      type="button"
                      aria-label={t('week.emptyCell', { matter: title(row), date: format.date(cell.date) })}
                      onClick={() => onAdd({ matter_id: row.matter.id!, task_id: row.task?.id, date: cell.date })}
                      className="group grid h-9 w-full place-items-center rounded-md outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <PlusIcon aria-hidden className="size-3.5 text-muted-foreground/60 group-hover:text-foreground" />
                    </button>
                  )}
                </td>
              ))}
              <td className="border-b px-3 text-end font-medium tabular-nums"><Ref>{row.total}</Ref></td>
            </tr>
          ))}
        </tbody>
        <tfoot className="font-medium">
          <tr>
            <th scope="row" className="sticky start-0 z-10 border-e bg-card px-3 py-2.5 text-start">
              {t('week.total')}
              <span className="block font-normal text-muted-foreground">{t('week.billable')}: <Ref>{week.billable}</Ref></span>
            </th>
            {week.days.map((day) => <td key={day.date} className="border-e text-center tabular-nums"><Ref>{day.total}</Ref></td>)}
            <td className="px-3 text-end tabular-nums"><Ref>{week.total}</Ref></td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}
