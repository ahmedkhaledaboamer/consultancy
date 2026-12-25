import { useTranslation } from 'react-i18next'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { PageHeader } from '@/components/common/page-header'
import { QueryView } from '@/components/common/states'
import { RowsSkeleton } from '@/components/common/widget'
import { useFormat } from '@/lib/use-format'
import { useMatter } from '../hooks'
import type { Matter } from '../types'
import { ClientStep } from '../wizard/client-step'
import { ConflictStep } from '../wizard/conflict-step'
import { DetailsStep } from '../wizard/details-step'
import { FeesStep } from '../wizard/fees-step'
import { PartiesStep } from '../wizard/parties-step'
import { ReviewStep } from '../wizard/review-step'
import { Stepper } from '../wizard/stepper'
import { isReachable, lastReachable, nextStep, previousStep, STEPS, type Step } from '../wizard/steps'
import { TeamStep } from '../wizard/team-step'

/**
 * Creates a matter, continues a draft, or edits an existing matter. The draft is stored after every
 * step, so the wizard can be left and resumed at any point.
 */
export function MatterSetupPage() {
  const { id } = useParams()
  return id ? <ExistingMatter id={id} /> : <NewMatter />
}

const stepPath = (id: string, step: Step) => `/matters/${id}/setup?step=${step}`

function NewMatter() {
  const { t } = useTranslation('matters')
  const navigate = useNavigate()
  const [params] = useSearchParams()
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <PageHeader title={t('new')} description={t('wizard.description')} />
      <Stepper current="client" />
      <ClientStep
        preselected={params.get('client') ?? undefined}
        onSaved={(matter, exit) => {
          if (exit) toast.success(t('wizard.draftSaved'))
          void navigate(exit ? '/matters' : stepPath(matter.id, 'details'), { replace: !exit, state: { continued: !exit } })
        }}
      />
    </div>
  )
}

function ExistingMatter({ id }: { id: string }) {
  return (
    <QueryView page query={useMatter(id)} skeleton={<RowsSkeleton />}>
      {(matter) =>
        matter.status === 'closed' ? <Navigate to={`/matters/${id}`} replace /> : <Wizard key={matter.id} matter={matter} />
      }
    </QueryView>
  )
}

function Wizard({ matter }: { matter: Matter }) {
  const { t } = useTranslation('matters')
  const format = useFormat()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const requested = STEPS.find((step) => step === params.get('step'))
  const step = requested && isReachable(requested, matter) ? requested : lastReachable(matter)
  const isDraft = matter.status === 'draft'

  const open = (next: Step) => void navigate(stepPath(matter.id, next))
  const exit = () => void navigate(isDraft ? '/matters' : `/matters/${matter.id}`)
  const actions = { matter, onBack: () => open(previousStep(step)), onNext: () => open(nextStep(step)), onExit: exit }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <PageHeader
        title={t(isDraft ? 'new' : 'wizard.editTitle')}
        description={`\u2066${matter.id}\u2069 · ${format.text(matter.title)} · ${format.text(matter.client.name)}`}
      />
      <Stepper current={step} matter={matter} onOpen={open} />
      {/* The key gives every step a fresh form and its own warning about unsaved changes. */}
      <div key={step} className="min-w-0">
        {step === 'client' && (
          <ClientStep
            matter={matter}
            onSaved={(_, leave) => {
              if (!leave) {
                open('details')
                return
              }
              toast.success(t(isDraft ? 'wizard.draftSaved' : 'wizard.saved'))
              exit()
            }}
          />
        )}
        {step === 'details' && <DetailsStep {...actions} />}
        {step === 'parties' && <PartiesStep {...actions} />}
        {step === 'conflict' && <ConflictStep {...actions} />}
        {step === 'team' && <TeamStep {...actions} />}
        {step === 'fees' && <FeesStep {...actions} />}
        {step === 'review' && (
          <ReviewStep {...actions} onOpen={open} onFinish={() => void navigate(`/matters/${matter.id}`)} />
        )}
      </div>
    </div>
  )
}
