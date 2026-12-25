import { zodResolver } from '@hookform/resolvers/zod'
import { PencilIcon, PlusIcon, Trash2Icon } from 'lucide-react'
import { useState } from 'react'
import { FormProvider, useForm, useWatch, type Resolver } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { ConfirmDialog } from '@/components/common/confirm-dialog'
import { ChoiceField, SelectField, TextField } from '@/components/common/fields'
import { FormDialog } from '@/components/common/form-dialog'
import { EmptyState } from '@/components/common/states'
import { StatusBadge } from '@/components/common/status-badge'
import { Widget } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { useCan } from '@/features/auth/hooks'
import { applyServerErrors } from '@/lib/form-errors'
import { useApiErrorMessage } from '@/lib/use-form-errors'
import { useFormat } from '@/lib/use-format'
import { message, optionalEmail, optionalPhone, text } from '@/lib/validation'
import { useRemoveParty, useSaveParty } from '../hooks'
import { PARTY_RELATIONS, PARTY_ROLES, type Matter, type Party, type PartyInput, type PartyRole } from '../types'

/** Opponents and related parties. Used by the matter's own tab and by the wizard. */
export function PartiesEditor({ matter }: { matter: Matter }) {
  const { t } = useTranslation(['matters', 'common'])
  const format = useFormat()
  const canManage = useCan()('matters.manage') && matter.status !== 'closed'
  const errorMessage = useApiErrorMessage()
  const remove = useRemoveParty(matter.id)
  const [editing, setEditing] = useState<{ role: PartyRole; party?: Party }>()
  const [removing, setRemoving] = useState<Party>()

  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      {PARTY_ROLES.map((role) => {
        const parties = matter.parties.filter((party) => party.role === role)
        return (
          <Widget
            key={role}
            title={t(`parties.${role}.title`)}
            description={t(`parties.${role}.description`)}
            action={
              canManage && (
                <Button type="button" variant="outline" size="sm" onClick={() => setEditing({ role })}>
                  <PlusIcon />
                  {t(`parties.${role}.add`)}
                </Button>
              )
            }
          >
            {parties.length === 0 ? (
              <EmptyState title={t(`parties.${role}.empty`)} />
            ) : (
              <ul className="divide-y border-t">
                {parties.map((party) => {
                  const name = format.text(party.name)
                  return (
                    <li key={party.id} className="flex items-start gap-3 px-4 py-3 text-sm">
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-2 font-medium">
                          <bdi>{name}</bdi>
                          {party.relation && <StatusBadge tone="neutral">{t(`parties.relations.${party.relation}`)}</StatusBadge>}
                        </p>
                        <p className="text-muted-foreground">
                          {t(`parties.kinds.${party.type}`)}
                          {party.identifier && <> · <bdi dir="ltr">{party.identifier}</bdi></>}
                        </p>
                        {(party.phone || party.email) && (
                          <p className="flex flex-wrap gap-x-3 text-muted-foreground">
                            {party.phone && <bdi dir="ltr">{party.phone}</bdi>}
                            {party.email && <bdi dir="ltr" className="break-all">{party.email}</bdi>}
                          </p>
                        )}
                      </div>
                      {canManage && (
                        <div className="flex gap-1">
                          <Button type="button" variant="ghost" size="icon" aria-label={t('parties.edit', { name })} onClick={() => setEditing({ role, party })}>
                            <PencilIcon />
                          </Button>
                          <Button type="button" variant="ghost" size="icon" aria-label={t('parties.remove', { name })} onClick={() => setRemoving(party)}>
                            <Trash2Icon />
                          </Button>
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </Widget>
        )
      })}
      {editing && <PartyDialog matterId={matter.id} {...editing} onClose={() => setEditing(undefined)} />}
      <ConfirmDialog
        open={removing !== undefined}
        title={t('parties.removeTitle')}
        description={removing ? t('parties.removeDescription', { name: format.text(removing.name) }) : ''}
        confirm={t('common:actions.remove')}
        destructive
        pending={remove.isPending}
        onCancel={() => setRemoving(undefined)}
        onConfirm={() =>
          removing &&
          remove.mutate(removing.id, {
            onSuccess: () => setRemoving(undefined),
            onError: (error) => toast.error(errorMessage(error)),
          })
        }
      />
    </div>
  )
}

const schema = z
  .object({
    role: z.enum(PARTY_ROLES),
    relation: z.string(),
    type: z.enum(['individual', 'company']),
    name_en: text,
    name_ar: text,
    identifier: text,
    phone: optionalPhone,
    email: optionalEmail,
  })
  .refine((v) => v.name_en || v.name_ar, { path: ['name_en'], error: message('oneName'), when: () => true })
  .refine((v) => v.role === 'opponent' || v.relation, { path: ['relation'], error: message('required'), when: () => true })
type PartyFormValues = Omit<PartyInput, 'relation'> & { relation: string }

function PartyDialog({ matterId, role, party, onClose }: { matterId: string; role: PartyRole; party?: Party; onClose: () => void }) {
  const { t } = useTranslation(['matters', 'common'])
  const errorMessage = useApiErrorMessage()
  const save = useSaveParty(matterId)
  const [error, setError] = useState<string>()
  const form = useForm<PartyFormValues>({
    resolver: zodResolver(schema) as Resolver<PartyFormValues>,
    defaultValues: {
      role,
      relation: party?.relation ?? '',
      type: party?.type ?? 'company',
      name_en: party?.name.en ?? '',
      name_ar: party?.name.ar ?? '',
      identifier: party?.identifier ?? '',
      phone: party?.phone ?? '',
      email: party?.email ?? '',
    },
  })
  const type = useWatch({ control: form.control, name: 'type' })
  const submit = form.handleSubmit(async (values) => {
    setError(undefined)
    try {
      const relation = role === 'related_party' ? (values.relation as PartyInput['relation']) : null
      await save.mutateAsync({ partyId: party?.id, input: { ...values, relation } })
      onClose()
    } catch (failure) {
      if (!applyServerErrors(form, failure)) setError(errorMessage(failure))
    }
  })
  return (
    <FormProvider {...form}>
      <FormDialog
        title={t(party ? 'parties.editTitle' : `parties.${role}.add`)}
        description={t('parties.checkHint')}
        submit={t('common:actions.save')}
        dirty={form.formState.isDirty}
        pending={form.formState.isSubmitting}
        error={error}
        onSubmit={(event) => void submit(event)}
        onClose={onClose}
      >
        <ChoiceField
          name="type"
          label={t('parties.kind')}
          options={(['company', 'individual'] as const).map((value) => ({ value, label: t(`parties.kinds.${value}`) }))}
        />
        {role === 'related_party' && (
          <SelectField
            name="relation"
            label={t('parties.relation')}
            options={PARTY_RELATIONS.map((value) => ({ value, label: t(`parties.relations.${value}`) }))}
          />
        )}
        <TextField name="name_en" label={t('parties.nameEn')} script="english" />
        <TextField name="name_ar" label={t('parties.nameAr')} script="arabic" />
        <TextField name="identifier" label={t(type === 'company' ? 'parties.licence' : 'parties.idNumber')} script="code" optional />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField name="phone" label={t('parties.phone')} type="tel" script="code" optional />
          <TextField name="email" label={t('parties.email')} type="email" script="code" optional />
        </div>
      </FormDialog>
    </FormProvider>
  )
}
