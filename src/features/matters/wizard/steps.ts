import { needsOpponent, TYPE_FIELDS } from '../fields'
import type { Matter } from '../types'

export const STEPS = ['client', 'details', 'parties', 'conflict', 'team', 'fees', 'review'] as const
export type Step = (typeof STEPS)[number]

export interface StepProps {
  matter: Matter
  onBack: () => void
  onNext: () => void
  /** Leaves the wizard; what was saved stays. */
  onExit: () => void
}

/** Whether a step holds everything it needs. Only used to guide the user; the API has the last word. */
function isComplete(step: Step, matter: Matter): boolean {
  switch (step) {
    case 'client':
    case 'team':
      return true
    case 'details':
      return (
        matter.type !== null &&
        Boolean(matter.title_input.en || matter.title_input.ar) &&
        TYPE_FIELDS[matter.type].every(({ name, required }) => !required || matter.details[name])
      )
    case 'parties':
      return !needsOpponent(matter.type) || matter.parties.some((party) => party.role === 'opponent')
    case 'conflict':
      return !['not_run', 'outdated', 'open'].includes(matter.conflict.state)
    case 'fees':
      return matter.fee !== null
    default:
      return false
  }
}

/** Steps open one after another. The last reachable one is also where a saved draft continues. */
export const lastReachable = (matter: Matter): Step => STEPS.find((step) => !isComplete(step, matter)) ?? 'review'

export const isReachable = (step: Step, matter: Matter) => STEPS.indexOf(step) <= STEPS.indexOf(lastReachable(matter))

export const nextStep = (step: Step): Step => STEPS[STEPS.indexOf(step) + 1] ?? 'review'
export const previousStep = (step: Step): Step => STEPS[STEPS.indexOf(step) - 1] ?? 'client'
