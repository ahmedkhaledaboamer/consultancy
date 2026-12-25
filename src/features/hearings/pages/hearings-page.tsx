import { ChevronLeftIcon, ChevronRightIcon, PlusIcon, PrinterIcon } from 'lucide-react'
import { lazy, Suspense } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { FilterBar, FilterSelect } from '@/components/common/filter-bar'
import { PageHeader } from '@/components/common/page-header'
import { EmptyState, QueryView } from '@/components/common/states'
import { UrlTabs } from '@/components/common/url-tabs'
import { RowsSkeleton, Widget } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useAdvocateOptions } from '@/features/advocates/hooks'
import { useCan } from '@/features/auth/hooks'
import { useCourtOptions } from '@/features/cases/hooks'
import { useConsultants } from '@/features/clients/hooks'
import { isDate, todayInDubai } from '@/lib/dubai-time'
import type { IsoDate, LocalizedText } from '@/lib/types'
import { useDateText } from '@/lib/use-date-text'
import { useFormat } from '@/lib/use-format'
import { useListParams } from '@/lib/use-list-params'
import { useMediaQuery } from '@/lib/use-media-query'
import { HearingList } from '../components/hearing-list'
import { HearingStateBadge } from '../components/state-badge'
import { groupByDay } from '../group-by-day'
import { useHearingList } from '../hooks'
import { HEARING_VIEWS, rangeOf, turn, type HearingView } from '../range'
import { HEARING_STATES, type HearingFilters } from '../types'

// The calendar library is large, so it only loads for the views that need it.
const HearingsCalendar = lazy(() => import('../components/hearings-calendar'))

export function HearingsPage() {
  const { t } = useTranslation(['hearings', 'cases'])
  const format = useFormat()
  const can = useCan()
  const { filters, filtered, set, reset } = useListParams(['consultant', 'advocate', 'court'] as const)
  const needsUpdate = useHearingList({ ...filters, state: 'needs_update' })
  const people = useConsultants().data ?? []
  const advocates = useAdvocateOptions().data ?? []
  const courts = useCourtOptions().data?.courts ?? []
  const named = (rows: { id: string; name: LocalizedText }[]) => rows.map(({ id, name }) => ({ value: id, label: format.text(name) }))
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <PageHeader
        title={t('title')}
        description={t('description')}
        actions={can('cases.manage') && (
          <Button asChild>
            <Link to="/hearings/new"><PlusIcon />{t('new')}</Link>
          </Button>
        )}
      />
      <div className="rounded-lg border bg-card *:border-b-0">
        <FilterBar filtered={filtered} onReset={reset}>
          <FilterSelect label={t('filter.consultant')} all={t('cases:list.allConsultants')} value={filters.consultant} options={named(people)} onChange={(consultant) => set({ consultant })} />
          <FilterSelect label={t('filter.advocate')} all={t('cases:list.allAdvocates')} value={filters.advocate} options={named(advocates)} onChange={(advocate) => set({ advocate })} />
          <FilterSelect label={t('filter.court')} all={t('cases:list.allCourts')} value={filters.court} options={named(courts)} onChange={(court) => set({ court })} />
        </FilterBar>
      </div>
      <UrlTabs
        label={t('tabs.label')}
        tabs={[
          { key: 'calendar', label: t('tabs.calendar'), content: <CalendarTab filters={filters} /> },
          {
            key: 'update',
            label: t('tabs.needsUpdate', { count: needsUpdate.data?.length ?? 0 }),
            content: (
              <Widget title={t('needs.title')} description={t('needs.description')}>
                <QueryView
                  query={needsUpdate}
                  skeleton={<RowsSkeleton />}
                  isEmpty={(rows) => rows.length === 0}
                  empty={<EmptyState title={t('needs.empty')} />}
                >
                  {(rows) => <HearingList hearings={rows} />}
                </QueryView>
              </Widget>
            ),
          },
        ]}
      />
    </div>
  )
}

function CalendarTab({ filters }: { filters: Pick<HearingFilters, 'consultant' | 'advocate' | 'court'> }) {
  const { t } = useTranslation('hearings')
  const isPhone = useMediaQuery('(width < 48rem)')
  const { filters: params, set } = useListParams(['view', 'date'] as const)
  const view = HEARING_VIEWS.find((name) => name === params.view) ?? (isPhone ? 'agenda' : 'month')
  const date = isDate(params.date) ? params.date : todayInDubai()
  const range = rangeOf(view, date)
  const query = useHearingList({ ...filters, ...range })
  const printing = new URLSearchParams({
    range: view === 'day' ? 'day' : 'week', date, ...Object.fromEntries(Object.entries(filters).filter(([, value]) => value)),
  })
  return (
    <section aria-label={t('tabs.calendar')} className="min-w-0 rounded-lg border bg-card">
      <div className="flex flex-wrap items-center gap-2 p-3">
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" aria-label={t('nav.previous')} onClick={() => set({ date: turn(view, date, -1) })}>
            <ChevronLeftIcon className="rtl:-scale-x-100" />
          </Button>
          <Button variant="outline" size="icon" aria-label={t('nav.next')} onClick={() => set({ date: turn(view, date, 1) })}>
            <ChevronRightIcon className="rtl:-scale-x-100" />
          </Button>
          <Button variant="outline" onClick={() => set({ date: '' })}>{t('nav.today')}</Button>
        </div>
        <RangeTitle view={view} date={date} range={range} />
        <div className="flex flex-wrap items-center gap-2 sm:ms-auto">
          <Input
            type="date"
            dir="ltr"
            aria-label={t('nav.date')}
            value={date}
            className="w-36"
            onChange={(event) => isDate(event.target.value) && set({ date: event.target.value })}
          />
          <div role="group" aria-label={t('view.label')} className="flex rounded-lg border bg-card p-0.5">
            {HEARING_VIEWS.map((name) => (
              <Button key={name} size="sm" variant={view === name ? 'secondary' : 'ghost'} aria-pressed={view === name} onClick={() => set({ view: name })}>
                {t(`view.${name}`)}
              </Button>
            ))}
          </div>
          <Button asChild variant="outline">
            <Link to={`/hearings/print?${printing}`}>
              <PrinterIcon />
              {t(view === 'day' ? 'printDay' : 'printWeek')}
            </Link>
          </Button>
        </div>
      </div>
      <QueryView query={query} skeleton={<div className="p-3"><Skeleton className="h-96" /></div>}>
        {(hearings) => view === 'agenda' ? (
          hearings.length === 0 ? <EmptyState title={t('agenda.empty')} className="border-t py-16" /> : (
            <ol aria-label={t('agenda.label')}>
              {groupByDay(hearings).map(([day, rows]) => (
                <li key={day}>
                  <DayHeading day={day} />
                  <HearingList hearings={rows} dates={false} />
                </li>
              ))}
            </ol>
          )
        ) : (
          <>
            {hearings.length === 0 && <p role="status" className="border-t px-4 py-2 text-sm text-muted-foreground">{t('agenda.empty')}</p>}
            <div className="overflow-x-auto">
              {/* Without hearings there is nothing to scroll to, and no link for the keyboard to scroll with. */}
              <div className={view === 'day' || hearings.length === 0 ? undefined : 'min-w-3xl'}>
                <Suspense fallback={<p role="status" className="p-4 text-muted-foreground">{t('loadingCalendar')}</p>}>
                  <HearingsCalendar view={view} date={date} hearings={hearings} />
                </Suspense>
              </div>
            </div>
            <dl className="flex flex-wrap items-center gap-2 border-t p-3 text-sm">
              <dt className="text-muted-foreground">{t('legend')}:</dt>
              {HEARING_STATES.map((state) => <dd key={state}><HearingStateBadge state={state} /></dd>)}
            </dl>
          </>
        )}
      </QueryView>
    </section>
  )
}

function DayHeading({ day }: { day: IsoDate }) {
  const { t } = useTranslation('hearings')
  const text = useDateText()
  return (
    <h3 className="border-t bg-muted px-4 py-1.5 text-sm font-medium">
      {text.weekday(day)} {text.date(day)}
      {day === todayInDubai() && ` (${t('nav.today')})`}
    </h3>
  )
}

function RangeTitle({ view, date, range }: { view: HearingView; date: IsoDate; range: { from: IsoDate; to: IsoDate } }) {
  const { t } = useTranslation('hearings')
  const format = useFormat()
  const text = useDateText()
  return (
    <h2 aria-live="polite" className="px-1 font-semibold">
      {view === 'month' ? format.month(date.slice(0, 7), 'long')
        : view === 'day' ? `${text.weekday(date)} ${text.date(date)}`
        : t('printing.range', { from: text.date(range.from), to: text.date(range.to) })}
    </h2>
  )
}
