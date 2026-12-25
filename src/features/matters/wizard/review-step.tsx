import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { DetailsList } from '@/components/common/details-list'
import { EmptyState } from '@/components/common/states'
import { Widget } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { KycBadge } from '@/features/clients/components/badges'
import { useFormat } from '@/lib/use-format'
import { FeeDetails, MatterDetails, TeamDetails } from '../components/matter-facts'
import { RequirementsList } from '../components/requirements-list'
import { useStatusFlow } from '../components/use-status-flow'
import type { Matter } from '../types'
import { StepFrame } from './step-frame'
import type { Step } from './steps'

export function ReviewStep({
  matter,
  onBack,
  onExit,
  onOpen,
  onFinish,
}: {
  matter: Matter
  onBack: () => void
  onExit: () => void
  onOpen: (step: Step) => void
  onFinish: () => void
}) {
  const { t } = useTranslation(['matters', 'common'])
  const format = useFormat()
  const { request, pending, dialogs } = useStatusFlow(onFinish)
  const isDraft = matter.status === 'draft'

  const section = (step: Step, content: ReactNode) => (
    <Widget
      title={t(`steps.${step}`)}
      action={
        <Button type="button" variant="ghost" size="sm" aria-label={t('wizard.editStep', { step: t(`steps.${step}`) })} onClick={() => onOpen(step)}>
          {t('common:actions.edit')}
        </Button>
      }
    >
      {content}
    </Widget>
  )

  return (
    <>
      <StepFrame
        isDraft={isDraft}
        pending={pending}
        next={t(isDraft ? 'wizard.create' : 'wizard.done')}
        onBack={onBack}
        onSaveDraft={isDraft ? onExit : undefined}
        onSubmit={() => (isDraft ? request(matter, 'conflict_review') : onFinish())}
      >
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <Widget title={t('activation.title')} description={t('activation.description')} className="lg:col-span-2">
            <RequirementsList matter={matter} />
          </Widget>
          {section('client', (
            <DetailsList
              items={[
                { label: t('overview.name'), value: format.text(matter.client.name) },
                { label: t('overview.kyc'), value: <KycBadge status={matter.client_kyc} /> },
              ]}
            />
          ))}
          {section('conflict', <p className="px-4 pb-4 text-sm font-medium">{t(`conflictState.${matter.conflict.state}`)}</p>)}
          {section('details', <MatterDetails matter={matter} />)}
          <div className="grid gap-4">
            {section('parties', matter.parties.length === 0 ? (
              <p className="px-4 pb-4 text-sm text-muted-foreground">{t('wizard.noParties')}</p>
            ) : (
              <ul className="grid gap-2 px-4 pb-4 text-sm">
                {matter.parties.map((party) => (
                  <li key={party.id}>
                    <span className="block text-muted-foreground">
                      {party.relation ? t(`parties.relations.${party.relation}`) : t('parties.opponentLabel')}
                    </span>
                    <bdi className="font-medium">{format.text(party.name)}</bdi>
                  </li>
                ))}
              </ul>
            ))}
            {section('team', <TeamDetails matter={matter} />)}
            {section('fees', matter.fee ? <FeeDetails fee={matter.fee} /> : <EmptyState title={t('fee.none')} />)}
          </div>
        </div>
      </StepFrame>
      {dialogs}
    </>
  )
}
