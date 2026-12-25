import { zodResolver } from '@hookform/resolvers/zod'
import { FormProvider, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { SelectField, TextField } from '@/components/common/fields'
import { FormDialog } from '@/components/common/form-dialog'
import { Note } from '@/components/common/note'
import { useClients } from '@/features/clients/hooks'
import { env } from '@/lib/env'
import { ROLES } from '@/lib/permissions'
import { useFormSubmit } from '@/lib/use-form-submit'
import { useFormat } from '@/lib/use-format'
import { email, message, requiredText, text } from '@/lib/validation'
import { useSaveUser } from '../hooks'
import type { UserAccount } from '../types'

const schema = z
  .object({ name_en: requiredText, name_ar: requiredText, title_en: requiredText, title_ar: requiredText, email, role: requiredText, client_id: text })
  .superRefine((values, context) => {
    if (values.role === 'client' && !values.client_id) context.addIssue({ code: 'custom', path: ['client_id'], message: message('required') })
  })

export function UserDialog({ user, onClose }: { user?: UserAccount; onClose: () => void }) {
  const { t } = useTranslation(['settings', 'common'])
  const format = useFormat()
  const save = useSaveUser(user?.id)
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      name_en: user?.name.en ?? '', name_ar: user?.name.ar ?? '', title_en: user?.title.en ?? '', title_ar: user?.title.ar ?? '', email: user?.email ?? '', role: user?.role ?? '',
      client_id: user?.client?.id ?? '',
    },
  })
  const role = useWatch({ control: form.control, name: 'role' })
  const dialog = useFormSubmit(form, async (values) => {
    await save.mutateAsync(values)
    toast.success(t(user ? 'users.saved' : 'users.sent'))
  }, onClose)
  // A staff account never becomes a client account, or the other way round.
  const roles = ROLES.filter((value) => !user || (value === 'client') === (user.role === 'client'))
  return (
    <FormProvider {...form}>
      <FormDialog title={t(user ? 'users.editTitle' : 'users.invite')} submit={t(user ? 'users.save' : 'users.send')} {...dialog} onClose={onClose}>
        {!user && <Note>{env.demoAccounts && t('users.inviteDemo')} {t('users.inviteNote')}</Note>}
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField name="name_en" label={t('users.nameEn')} script="english" />
          <TextField name="name_ar" label={t('users.nameAr')} script="arabic" />
          <TextField name="title_en" label={t('users.titleEn')} script="english" />
          <TextField name="title_ar" label={t('users.titleAr')} script="arabic" />
        </div>
        <TextField name="email" label={t('users.email')} type="email" script="code" />
        <SelectField
          name="role"
          label={t('users.role')}
          disabled={user && !user.can.change_role}
          hint={user?.role === 'client' ? t('users.roleFixed') : user?.can.blocked ? format.text(user.can.blocked) : undefined}
          options={roles.map((value) => ({ value, label: t(`common:roles.${value}`) }))}
        />
        {role === 'client' && !user && <ClientField />}
        {role === 'client' && user?.client && <p className="text-sm text-muted-foreground">{t('users.client')}: {format.text(user.client.name)}</p>}
      </FormDialog>
    </FormProvider>
  )
}

function ClientField() {
  const { t } = useTranslation('settings')
  const format = useFormat()
  const clients = useClients({ per_page: 100, sort: 'name' })
  return (
    <SelectField name="client_id" label={t('users.client')} hint={t('users.clientHint')} options={(clients.data?.data ?? []).map(({ id, name }) => ({ value: id, label: format.text(name) }))} />
  )
}
