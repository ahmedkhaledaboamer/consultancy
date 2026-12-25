import { dubaiDate, dubaiTime } from '@/lib/dubai-time'
import type { IsoDate, IsoDateTime } from '@/lib/types'
import { useFormat } from '@/lib/use-format'

/** Keeps a number, date or reference in left-to-right order inside a translated sentence. */
export const ltr = (value: string) => `\u2066${value}\u2069`

/** Court dates in Arabic are written in digits, so they can stay left to right: 25/12/2026. */
const digits = (date: IsoDate) => date.split('-').reverse().join('/')

/** The same dates as DateText and DateTimeText, for messages and labels. */
export function useDateText() {
  const format = useFormat()
  const date = (value: IsoDate | IsoDateTime) => {
    const day = value.length === 10 ? value : dubaiDate(value)
    return ltr(format.isRtl ? digits(day) : format.date(day))
  }
  return {
    date,
    time: (value: IsoDateTime) => ltr(dubaiTime(value)),
    dateTime: (value: IsoDateTime) => `${date(value)}${format.isRtl ? '، ' : ', '}${ltr(dubaiTime(value))}`,
    weekday: (value: IsoDate | IsoDateTime) =>
      new Intl.DateTimeFormat(format.language === 'ar' ? 'ar-AE' : 'en-AE', { weekday: 'long', timeZone: 'Asia/Dubai' }).format(
        new Date(value.length === 10 ? `${value}T12:00:00+04:00` : value),
      ),
  }
}
