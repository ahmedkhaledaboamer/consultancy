import { zodResolver } from '@hookform/resolvers/zod'
import { PencilIcon, PlusIcon, Trash2Icon } from 'lucide-react'
import { useState } from 'react'
import { FormProvider, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/common/confirm-dialog'
import { CheckboxField, TextField } from '@/components/common/fields'
import { FormDialog } from '@/components/common/form-dialog'
import { EmptyState } from '@/components/common/states'
import { StatusBadge } from '@/components/common/status-badge'
import { Widget } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { useCan } from '@/features/auth/hooks'
import { applyServerErrors } from '@/lib/form-errors'
import { useApiErrorMessage } from '@/lib/use-form-errors'
import { useFormat } from '@/lib/use-format'
import { useRemoveContact, useSaveContact } from '../hooks'
import { contactSchema } from '../schemas'
import type { Client, Contact } from '../types'

export function ContactsTab({ client }: { client: Client }) {
  const { t } = useTranslation(['clients', 'common'])
  const format = useFormat()
  const canManage = useCan()('clients.manage')
  const errorMessage = useApiErrorMessage()
  const remove = useRemoveContact(client.id)
  const [editing, setEditing] = useState<Contact | 'new'>()
  const [removing, setRemoving] = useState<Contact>()

  return (
    <Widget
      title={t('contacts.title')}
      action={
        canManage && (
          <Button variant="outline" size="sm" onClick={() => setEditing('new')}>
            <PlusIcon />
            {t('contacts.add')}
          </Button>
        )
      }
    >
      {client.contacts.length === 0 ? (
        <EmptyState title={t('contacts.empty')} />
      ) : (
        <ul className="divide-y border-t">
          {client.contacts.map((contact) => (
            <li key={contact.id} className="flex flex-wrap items-center gap-x-6 gap-y-1 px-4 py-3 text-sm">
              <div className="min-w-48 flex-1">
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  {format.text(contact.name)}
                  {contact.primary && <StatusBadge tone="neutral">{t('contacts.primary')}</StatusBadge>}
                </p>
                <p className="text-muted-foreground"><bdi>{format.text(contact.position)}</bdi></p>
              </div>
              <div className="min-w-48 flex-1">
                {contact.phone && <a href={`tel:${contact.phone.replaceAll(' ', '')}`} className="block underline-offset-4 hover:underline"><bdi dir="ltr">{contact.phone}</bdi></a>}
                {contact.email && <a href={`mailto:${contact.email}`} className="block break-all text-muted-foreground underline-offset-4 hover:underline"><bdi dir="ltr">{contact.email}</bdi></a>}
              </div>
              {canManage && (
                <div className="flex gap-1">
                  <Button variant="ghost" size="icon" aria-label={t('contacts.edit', { name: format.text(contact.name) })} onClick={() => setEditing(contact)}>
                    <PencilIcon />
                  </Button>
                  <Button variant="ghost" size="icon" aria-label={t('contacts.remove', { name: format.text(contact.name) })} onClick={() => setRemoving(contact)}>
                    <Trash2Icon />
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {editing && (
        <ContactDialog clientId={client.id} contact={editing === 'new' ? undefined : editing} onClose={() => setEditing(undefined)} />
      )}
      <ConfirmDialog
        open={removing !== undefined}
        title={t('contacts.removeTitle')}
        description={removing ? format.text(removing.name) : ''}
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
    </Widget>
  )
}

function ContactDialog({ clientId, contact, onClose }: { clientId: string; contact?: Contact; onClose: () => void }) {
  const { t } = useTranslation(['clients', 'common'])
  const format = useFormat()
  const errorMessage = useApiErrorMessage()
  const save = useSaveContact(clientId)
  const [error, setError] = useState<string>()
  const form = useForm({
    resolver: zodResolver(contactSchema),
    defaultValues: {
      name_en: contact?.name.en ?? '',
      name_ar: contact?.name.ar ?? '',
      position: contact ? format.text(contact.position) : '',
      phone: contact?.phone ?? '',
      email: contact?.email ?? '',
      primary: contact?.primary ?? false,
    },
  })
  const submit = form.handleSubmit(async (input) => {
    setError(undefined)
    try {
      await save.mutateAsync({ contactId: contact?.id, input })
      onClose()
    } catch (failure) {
      if (!applyServerErrors(form, failure)) setError(errorMessage(failure))
    }
  })
  return (
    <FormProvider {...form}>
      <FormDialog
        title={contact ? t('contacts.editTitle') : t('contacts.add')}
        submit={t('common:actions.save')}
        dirty={form.formState.isDirty}
        pending={form.formState.isSubmitting}
        error={error}
        onSubmit={(event) => void submit(event)}
        onClose={onClose}
      >
        <TextField name="name_en" label={t('form.nameEn')} script="english" />
        <TextField name="name_ar" label={t('form.nameAr')} script="arabic" />
        <TextField name="position" label={t('contacts.position')} optional />
        <TextField name="phone" label={t('form.phone')} type="tel" script="code" />
        <TextField name="email" label={t('form.email')} type="email" script="code" />
        <CheckboxField name="primary" label={t('contacts.makePrimary')} />
      </FormDialog>
    </FormProvider>
  )
}
