import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { SearchBox } from '@/components/common/filter-bar'
import { EmptyState, QueryView } from '@/components/common/states'
import { useUnsavedChanges } from '@/components/common/use-unsaved-changes'
import { RowsSkeleton } from '@/components/common/widget'
import { KycBadge } from '@/features/clients/components/badges'
import { useClients } from '@/features/clients/hooks'
import { useApiErrorMessage } from '@/lib/use-form-errors'
import { useFormat } from '@/lib/use-format'
import { useCreateMatter, useUpdateMatter } from '../hooks'
import type { Matter } from '../types'
import { StepFrame } from './step-frame'

/** The first step. Continuing from here creates the draft. */
export function ClientStep({
  matter,
  preselected = '',
  onSaved,
}: {
  matter?: Matter
  preselected?: string
  onSaved: (matter: Matter, exit: boolean) => void
}) {
  const { t } = useTranslation('matters')
  const format = useFormat()
  const errorMessage = useApiErrorMessage()
  const create = useCreateMatter()
  const update = useUpdateMatter(matter?.id ?? '')
  const initial = matter?.client.id ?? preselected
  const [selected, setSelected] = useState(initial)
  const [search, setSearch] = useState(initial)
  const [error, setError] = useState<string>()
  const query = useClients({ search, status: 'active', sort: 'name', per_page: 6 })
  const { allowLeave, prompt } = useUnsavedChanges(selected !== initial)
  const locked = matter !== undefined && matter.status !== 'draft'

  const save = async (exit: boolean) => {
    if (!selected) {
      setError(t('wizard.chooseClient'))
      return
    }
    setError(undefined)
    try {
      let saved = matter
      if (!saved) saved = await create.mutateAsync({ client_id: selected })
      else if (selected !== saved.client.id) saved = await update.mutateAsync({ client_id: selected })
      allowLeave()
      onSaved(saved, exit)
    } catch (failure) {
      setError(errorMessage(failure))
    }
  }

  return (
    <StepFrame
      error={error}
      isDraft={!locked}
      pending={create.isPending || update.isPending}
      onSaveDraft={() => void save(true)}
      onSubmit={() => void save(false)}
    >
      <section aria-label={t('steps.client')} className="overflow-hidden rounded-lg border bg-card">
        {locked ? (
          <p className="p-4 text-sm">
            <span className="font-medium">{format.text(matter.client.name)}</span>
            <span className="block text-muted-foreground">{t('wizard.clientLocked')}</span>
          </p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3 border-b p-3">
              <SearchBox label={t('wizard.searchClient')} value={search} onChange={setSearch} />
              <Link to="/clients/new" className="text-sm text-primary underline-offset-4 hover:underline">
                {t('wizard.newClient')}
              </Link>
            </div>
            <QueryView
              query={query}
              skeleton={<div className="pt-4"><RowsSkeleton /></div>}
              isEmpty={(result) => result.data.length === 0}
              empty={<EmptyState title={t('wizard.noClients')} />}
            >
              {(result) => (
                <fieldset>
                  <legend className="sr-only">{t('steps.client')}</legend>
                  <div className="divide-y">
                    {result.data.map((client) => (
                      <label
                        key={client.id}
                        className="flex cursor-pointer items-center gap-3 px-4 py-3 text-sm hover:bg-muted has-checked:bg-accent has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-inset"
                      >
                        <input
                          type="radio"
                          name="client"
                          value={client.id}
                          checked={selected === client.id}
                          onChange={() => setSelected(client.id)}
                          className="size-4 shrink-0 accent-primary outline-none"
                        />
                        <span className="flex-1">
                          <span className="block font-medium">{format.text(client.name)}</span>
                          <bdi dir="ltr" className="text-muted-foreground">{client.id}</bdi>
                        </span>
                        <KycBadge status={client.kyc_status} full />
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
            </QueryView>
          </>
        )}
      </section>
      {prompt}
    </StepFrame>
  )
}
