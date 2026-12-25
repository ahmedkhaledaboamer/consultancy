import { zodResolver } from '@hookform/resolvers/zod'
import { FormProvider, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { CheckboxField, SelectField, TextField } from '@/components/common/fields'
import { FormDialog } from '@/components/common/form-dialog'
import { useFormSubmit } from '@/lib/use-form-submit'
import { useFormat } from '@/lib/use-format'
import { requiredText, text } from '@/lib/validation'
import { useAccounts, useSaveAccount } from '../hooks'
import type { Account } from '../types'

const schema = (isNew: boolean) =>
  z.object({ code: requiredText, name_en: requiredText, name_ar: requiredText, parent_id: isNew ? requiredText : text, group: z.boolean() })

/** Adds an account, below `parent` when it is known, or changes one. */
export function AccountDialog({ account, parent, onClose }: { account?: Account; parent?: Account; onClose: () => void }) {
  const { t } = useTranslation('accounting')
  const format = useFormat()
  const accounts = useAccounts()
  const save = useSaveAccount(account?.id)
  const form = useForm({
    resolver: zodResolver(schema(!account)),
    defaultValues: {
      code: account?.code ?? '', name_en: account?.name.en ?? '', name_ar: account?.name.ar ?? '', parent_id: account?.parent_id ?? parent?.id ?? '',
      group: account?.group ?? false,
    },
  })
  const dialog = useFormSubmit(form, async (values) => {
    await save.mutateAsync(values)
    toast.success(t('accounts.saved'))
  }, onClose)
  const headings = (accounts.data ?? [])
    .filter((item) => item.group && item.active && !item.client_money)
    .map(({ id, code, name }) => ({ value: id, label: `\u2066${code}\u2069 ${format.text(name)}` }))
  return (
    <FormProvider {...form}>
      <FormDialog title={t(account ? 'accounts.edit' : 'accounts.new')} submit={t('accounts.save')} {...dialog} onClose={onClose}>
        {account
          ? <p className="text-sm text-muted-foreground">{t('accounts.parentFixed')}</p>
          : <SelectField name="parent_id" label={t('fields.heading')} options={headings} />}
        <TextField name="code" label={t('fields.code')} hint={t('accounts.codeHint')} script="code" inputMode="numeric" />
        <TextField name="name_en" label={t('fields.nameEn')} script="english" />
        <TextField name="name_ar" label={t('fields.nameAr')} script="arabic" />
        {!account && <CheckboxField name="group" label={t('accounts.group')} hint={t('accounts.groupHint')} />}
      </FormDialog>
    </FormProvider>
  )
}
