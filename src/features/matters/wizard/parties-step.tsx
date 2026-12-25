import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { PartiesEditor } from '../components/parties-editor'
import { needsOpponent } from '../fields'
import { StepFrame } from './step-frame'
import type { StepProps } from './steps'

/** Every party is saved as soon as it is added, so this step has nothing unsaved of its own. */
export function PartiesStep({ matter, onBack, onNext, onExit }: StepProps) {
  const { t } = useTranslation('matters')
  const [tried, setTried] = useState(false)
  const missing = needsOpponent(matter.type) && !matter.parties.some((party) => party.role === 'opponent')
  return (
    <StepFrame
      error={tried && missing ? t('wizard.opponentRequired') : undefined}
      isDraft={matter.status === 'draft'}
      onBack={onBack}
      onSaveDraft={onExit}
      onSubmit={() => (missing ? setTried(true) : onNext())}
    >
      <PartiesEditor matter={matter} />
    </StepFrame>
  )
}
