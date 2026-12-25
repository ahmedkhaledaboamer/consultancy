import FullCalendar, { type EventInput } from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/react/daygrid'
import arabic from '@fullcalendar/react/locales/ar'
import english from '@fullcalendar/react/locales/en-gb'
import classicThemePlugin from '@fullcalendar/react/themes/classic'
import timeGridPlugin from '@fullcalendar/react/timegrid'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { DUBAI, dubaiTime } from '@/lib/dubai-time'
import type { IsoDate } from '@/lib/types'
import { useFormat } from '@/lib/use-format'
import { STATE_LOOK } from '../states'
import type { CalendarView, HearingListItem } from '../types'
import './calendar.css'

const PLUGINS = [dayGridPlugin, timeGridPlugin, classicThemePlugin]
const VIEWS: Record<CalendarView, string> = { month: 'dayGridMonth', week: 'timeGridWeek', day: 'timeGridDay' }
// UAE documents use Western digits in both languages.
const LOCALES = { ar: { ...arabic, code: 'ar-AE-u-nu-latn-ca-gregory' }, en: { ...english, code: 'en-AE' } }
const CLOCK = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } as const

const pad = (hour: number) => `${String(hour).padStart(2, '0')}:00:00`

/** Working hours, stretched when a hearing is earlier or later, so none is ever out of sight. */
function hoursOf(hearings: HearingListItem[]) {
  let [from, to] = [8, 18]
  for (const { starts_at, ends_at } of hearings) {
    const [start, end] = [dubaiTime(starts_at), dubaiTime(ends_at)]
    from = Math.min(from, Number(start.slice(0, 2)))
    // Ending at or after midnight means the whole evening is needed.
    to = end <= start ? 24 : Math.max(to, Number(end.slice(0, 2)) + (end.endsWith(':00') ? 0 : 1))
  }
  return { slotMinTime: pad(from), slotMaxTime: pad(to) }
}

/**
 * The month, week and day views. Times are shown on the clock of Dubai, whatever the zone of the device,
 * and each hearing is a link, so the calendar works from the keyboard.
 */
export default function HearingsCalendar({ view, date, hearings }: { view: CalendarView; date: IsoDate; hearings: HearingListItem[] }) {
  const { t } = useTranslation(['hearings', 'common'])
  const format = useFormat()
  const navigate = useNavigate()
  const events = useMemo(
    () => hearings.map((hearing): EventInput => ({
      id: hearing.id,
      title: hearing.matter.title ? format.text(hearing.matter.title) : t('common:confidential.hidden'),
      start: hearing.starts_at,
      end: hearing.ends_at,
      url: `/hearings/${hearing.id}`,
      extendedProps: { hearing },
    })),
    [hearings, format, t],
  )
  return (
    <FullCalendar
      // The address decides what is shown. A new view or date is a new calendar.
      key={`${view}-${date}-${format.language}`}
      className="hearings-calendar"
      scopeClass="hearings-calendar"
      plugins={PLUGINS}
      timeZone={DUBAI}
      locale={LOCALES[format.language]}
      direction={format.isRtl ? 'rtl' : 'ltr'}
      firstDay={1}
      initialView={VIEWS[view]}
      initialDate={date}
      headerToolbar={false}
      height="auto"
      events={events}
      eventDisplay="block"
      // A hearing that ends just after midnight still belongs to the day it starts.
      nextDayThreshold="06:00:00"
      eventTimeFormat={CLOCK}
      slotHeaderFormat={CLOCK}
      dayHeaderFormat={view === 'month' ? { weekday: 'short' } : { weekday: 'short', day: 'numeric' }}
      allDaySlot={false}
      nowIndicator
      dayMaxEvents={3}
      moreLinkContent={({ num }) => t('more', { count: num })}
      {...hoursOf(hearings)}
      eventClass={({ event }) =>
        `border-0 border-s-3 px-1 py-0.5 no-underline outline-none hover:brightness-95 focus-visible:ring-2 focus-visible:ring-ring ${STATE_LOOK[(event.extendedProps.hearing as HearingListItem).state].event}`
      }
      eventContent={({ event }) => {
        const hearing = event.extendedProps.hearing as HearingListItem
        const { icon: Icon } = STATE_LOOK[hearing.state]
        return (
          <span className="flex min-w-0 items-start gap-1 text-xs leading-4 text-inherit">
            <Icon aria-hidden className="mt-0.5 size-3 shrink-0" />
            <span className="sr-only">{t(`state.${hearing.state}`)}: </span>
            <span className={view === 'month' ? 'truncate' : 'line-clamp-2'}>
              <bdi dir="ltr" className="font-medium tabular-nums">{dubaiTime(hearing.starts_at)}</bdi> {event.title}
            </span>
          </span>
        )
      }}
      eventClick={({ event, jsEvent }) => {
        // Ctrl or the middle button still opens a new tab, as with any link.
        if (jsEvent.ctrlKey || jsEvent.metaKey || jsEvent.shiftKey) return
        jsEvent.preventDefault()
        void navigate(event.url)
      }}
    />
  )
}
