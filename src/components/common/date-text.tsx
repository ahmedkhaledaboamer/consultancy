import { dubaiTime } from '@/lib/dubai-time'
import type { IsoDate, IsoDateTime } from '@/lib/types'
import { useDateText } from '@/lib/use-date-text'

export function DateText({ value, className }: { value: IsoDate | IsoDateTime; className?: string }) {
  const { date } = useDateText()
  return (
    <time dateTime={value} className={className}>
      <bdi dir="ltr" className="whitespace-nowrap">{date(value)}</bdi>
    </time>
  )
}

/** A date and a 24-hour time in Dubai. */
export function DateTimeText({ value, className }: { value: IsoDateTime; className?: string }) {
  const text = useDateText()
  return (
    <time dateTime={value} className={className}>
      <bdi dir="ltr" className="whitespace-nowrap">{text.date(value)}</bdi>{' '}
      <bdi dir="ltr" className="whitespace-nowrap">{dubaiTime(value)}</bdi>
    </time>
  )
}

export function TimeRange({ start, end }: { start: IsoDateTime; end: IsoDateTime }) {
  return (
    <time dateTime={start}>
      <bdi dir="ltr" className="whitespace-nowrap tabular-nums">{dubaiTime(start)}–{dubaiTime(end)}</bdi>
    </time>
  )
}

export function Reference({ value }: { value: string }) {
  return <bdi dir="ltr" className="whitespace-nowrap">{value}</bdi>
}
