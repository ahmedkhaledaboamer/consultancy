import { ArrowLeftIcon, PrinterIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { TimeRange } from '@/components/common/date-text'
import { MatterName } from '@/components/common/matter-link'
import { QueryView } from '@/components/common/states'
import { RowsSkeleton } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { CaseNumber } from '@/features/cases/components/badges'
import { addDays, isDate, todayInDubai } from '@/lib/dubai-time'
import type { IsoDate } from '@/lib/types'
import { useDateText } from '@/lib/use-date-text'
import { useFormat } from '@/lib/use-format'
import { groupByDay } from '../group-by-day'
import { useHearingList } from '../hooks'
import { rangeOf } from '../range'
import type { HearingListItem } from '../types'
import './print.css'

/** The hearings of one day or one week on paper. It has no menu or header around it. */
export function HearingsPrintPage() {
  const { t } = useTranslation('hearings')
  const text = useDateText()
  const [params] = useSearchParams()
  const period = params.get('range') === 'day' ? 'day' : 'week'
  const asked = params.get('date')
  const date = isDate(asked) ? asked : todayInDubai()
  const range = rangeOf(period, date)
  const filter = (name: string) => params.get(name) ?? undefined
  const [printedAt] = useState(() => new Date().toISOString())
  const query = useHearingList({ ...range, consultant: filter('consultant'), advocate: filter('advocate'), court: filter('court') })
  return (
    <main id="content" className="hearings-sheet min-h-svh p-4 sm:p-8 print:min-h-0 print:p-0">
      <div className="mx-auto max-w-5xl">
        <div className="mb-6 flex flex-wrap gap-2 print:hidden">
          <Button asChild variant="outline">
            <Link to={`/hearings?view=${period}&date=${date}`}><ArrowLeftIcon className="rtl:-scale-x-100" />{t('printing.back')}</Link>
          </Button>
          <Button variant="outline" onClick={() => window.print()}><PrinterIcon />{t('printing.print')}</Button>
        </div>
        <Heading title={t(`printing.${period}Title`)} period={period === 'day' ? `${text.weekday(date)} ${text.date(date)}` : t('printing.range', { from: text.date(range.from), to: text.date(range.to) })} />
        <QueryView query={query} skeleton={<RowsSkeleton />}>
          {(hearings) => <Days hearings={hearings} from={range.from} count={period === 'day' ? 1 : 7} />}
        </QueryView>
        <footer className="mt-6 border-t pt-2 text-xs text-muted-foreground">
          <p>{t('printing.confidential')}</p>
          <p>{t('printing.printed', { date: text.dateTime(printedAt) })}</p>
        </footer>
      </div>
    </main>
  )
}

function Heading({ title, period }: { title: string; period: string }) {
  const { t } = useTranslation()
  return (
    <header className="border-b pb-3">
      <p className="text-sm font-medium text-muted-foreground">{t('firm.name')}</p>
      <h1 className="text-xl font-semibold">{title}</h1>
      <p>{period}</p>
    </header>
  )
}

/** Every day has its place, so an empty day is seen to be empty. */
function Days({ hearings, from, count }: { hearings: HearingListItem[]; from: IsoDate; count: number }) {
  const { t } = useTranslation('hearings')
  const text = useDateText()
  const byDay = new Map(groupByDay(hearings))
  return Array.from({ length: count }, (_, i) => addDays(from, i)).map((day) => (
    <section key={day} className="mt-5">
      <h2 className="font-semibold">{text.weekday(day)} {text.date(day)}</h2>
      {byDay.has(day) ? <DayTable day={day} hearings={byDay.get(day)!} /> : <p className="text-sm text-muted-foreground">{t('printing.none')}</p>}
    </section>
  ))
}

function DayTable({ day, hearings }: { day: IsoDate; hearings: HearingListItem[] }) {
  const { t } = useTranslation('hearings')
  const format = useFormat()
  const text = useDateText()
  const columns = [t('fields.time'), t('fields.case'), t('fields.court'), t('fields.type'), t('fields.advocate'), t('fields.consultant')]
  return (
    <div className="mt-1.5 overflow-x-auto print:overflow-visible">
      <table aria-label={`${text.weekday(day)} ${text.date(day)}`} className="w-full min-w-2xl border text-start text-sm print:min-w-0 print:text-[9pt]">
        <thead>
          <tr>{columns.map((label) => <th key={label} scope="col" className="border-b px-2 py-1 text-start font-medium">{label}</th>)}</tr>
        </thead>
        <tbody>
          {hearings.map((hearing) => (
            <tr key={hearing.id} className="border-b align-top last:border-0">
              <td className="px-2 py-1.5 font-medium"><TimeRange start={hearing.starts_at} end={hearing.ends_at} /></td>
              <td className="px-2 py-1.5">
                <Link to={`/hearings/${hearing.id}`} className="font-medium underline-offset-4 hover:underline"><CaseNumber value={hearing.case.case_number} /></Link>
                <span className="block"><MatterName matter={hearing.matter} /></span>
                <span className="block text-muted-foreground">{format.text(hearing.client)}</span>
              </td>
              <td className="px-2 py-1.5">
                {format.text(hearing.court.name)}
                <span className="block text-muted-foreground">
                  {hearing.room ? <>{t('fields.room')} <bdi>{hearing.room}</bdi></> : t('fields.video')}
                </span>
              </td>
              <td className="px-2 py-1.5">{format.text(hearing.type.name)}</td>
              <td className="px-2 py-1.5">{hearing.advocate ? format.text(hearing.advocate.name) : '—'}</td>
              <td className="px-2 py-1.5">{format.text(hearing.consultant.name)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
