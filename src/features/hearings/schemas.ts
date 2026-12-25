import { z } from 'zod'
import type { CaseListItem } from '@/features/cases/types'
import { dubaiDate, dubaiTime } from '@/lib/dubai-time'
import { message, requiredDate, requiredText, text } from '@/lib/validation'
import type { Hearing, HearingInput, OutcomeInput } from './types'

const isTime = (v: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v)
const requiredTime = requiredText.refine((v) => !v || isTime(v), message('time'))

export type HearingFormValues = Omit<HearingInput, 'confirm_clash'>

export const hearingSchema: z.ZodType<HearingFormValues, HearingFormValues> = z
  .object({
    case_id: requiredText,
    date: requiredDate,
    time: requiredTime,
    duration_minutes: requiredText,
    type_id: requiredText,
    court_id: requiredText,
    room: text,
    video_link: text.refine((v) => !v || /^https:\/\/\S+$/.test(v), message('link')),
    advocate_id: requiredText,
    attendee_ids: z.array(z.string()),
    notes: text,
    required_documents: z.array(z.object({ name: requiredText, ready: z.boolean() })),
  })
  .refine((v) => v.room || v.video_link, { path: ['room'], error: message('place'), when: () => true })

export const hearingDefaults = (
  hearing: Hearing | undefined,
  first: { row?: CaseListItem; date: string },
  language: 'en' | 'ar',
): HearingFormValues => ({
  case_id: hearing?.case.id ?? first.row?.id ?? '',
  date: hearing ? dubaiDate(hearing.starts_at) : first.date,
  time: hearing ? dubaiTime(hearing.starts_at) : '',
  duration_minutes: String(hearing?.duration_minutes ?? 60),
  type_id: hearing?.type.id ?? '',
  court_id: hearing?.court.id ?? first.row?.court.id ?? '',
  room: hearing?.room ?? '',
  video_link: hearing?.video_link ?? '',
  advocate_id: hearing?.advocate?.id ?? first.row?.advocate?.id ?? '',
  attendee_ids: hearing?.attendees.map((person) => person.id) ?? (first.row ? [first.row.consultant.id] : []),
  notes: hearing?.notes[language] ?? '',
  required_documents: hearing?.required_documents ?? [],
})

export type OutcomeFormValues = Omit<OutcomeInput, 'confirm_clash'>

export const outcomeSchema: z.ZodType<OutcomeFormValues, OutcomeFormValues> = z
  .object({
    result: requiredText,
    decision: requiredText,
    actions: z.array(z.object({ title: requiredText, assignee_id: requiredText, due_on: requiredDate })),
    next_date: text,
    next_time: text.refine((v) => !v || isTime(v), message('time')),
    next_type_id: text,
  })
  .superRefine((values, context) => {
    // An adjournment always has a next date. Otherwise a date and a time go together.
    if (values.result === 'judgment' || (values.result !== 'adjourned' && !values.next_date && !values.next_time)) return
    for (const field of ['next_date', 'next_time'] as const) {
      if (!values[field]) context.addIssue({ code: 'custom', path: [field], message: message('required') })
    }
  })
