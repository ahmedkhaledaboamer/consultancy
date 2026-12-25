import { z } from 'zod'
import { duration, requiredDate, requiredText, text } from '@/lib/validation'

const work = { matter_id: requiredText, task_id: text, description: requiredText, billable: z.boolean() }
export const timerSchema = z.object(work)
export const entrySchema = z.object({ ...work, date: requiredDate, duration })
