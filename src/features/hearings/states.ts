import { CalendarIcon, CalendarSyncIcon, CircleAlertIcon, CircleCheckIcon, type LucideIcon } from 'lucide-react'
import type { Tone } from '@/components/common/status-badge'
import type { HearingState } from './types'

/** One icon and one colour for each state, the same in lists, on the calendar and in its legend. */
export const STATE_LOOK: Record<HearingState, { tone: Tone; icon: LucideIcon; event: string }> = {
  scheduled: { tone: 'neutral', icon: CalendarIcon, event: 'border-s-chart-1 bg-accent text-accent-foreground' },
  needs_update: { tone: 'warning', icon: CircleAlertIcon, event: 'border-s-warning bg-warning-soft text-warning' },
  held: { tone: 'success', icon: CircleCheckIcon, event: 'border-s-success bg-success-soft text-success' },
  adjourned: { tone: 'neutral', icon: CalendarSyncIcon, event: 'border-s-input border-dashed bg-card text-muted-foreground' },
}
