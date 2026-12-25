import { zodResolver } from '@hookform/resolvers/zod'
import { useId, useState } from 'react'
import { FormProvider, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { ActionDialog } from '@/components/common/action-dialog'
import { ChoiceField, MoneyField, TextAreaField, TextField } from '@/components/common/fields'
import { FormDialog } from '@/components/common/form-dialog'
import { MatterName } from '@/components/common/matter-link'
import { Money, Ref } from '@/components/common/money'
import { useClients } from '@/features/clients/hooks'
import { ClientMatterFields } from '@/features/matters/components/matter-fields'
import { useMatters } from '@/features/matters/hooks'
import { applyServerErrors } from '@/lib/form-errors'
import { dubaiToday } from '@/lib/today'
import { useFormat } from '@/lib/use-format'
import { message, money, reason, requiredDate, requiredText, text } from '@/lib/validation'
import { usePayable, useRequestMovement } from '../hooks'
import { REQUEST_TYPES, type MovementInput } from '../types'
import { FundsNotice } from './funds-parts'

const schema = z
  .object({
    type: z.enum(REQUEST_TYPES),
    client_id: requiredText,
    matter_id: requiredText,
    amount: money,
    date: requiredDate,
    reason,
    reference: requiredText,
    invoice_id: text,
  })
  .superRefine(({ type, invoice_id }, context) => {
    if (type === 'transfer' && !invoice_id) context.addIssue({ code: 'custom', path: ['invoice_id'], message: message('required') })
  })

/** Asks for a movement, then shows the amount and the client once more before anything is sent. */
export function MovementForm({ clientId = '', matterId = '', onClose }: { clientId?: string; matterId?: string; onClose: () => void }) {
  const { t } = useTranslation('funds')
  const format = useFormat()
  const listId = useId()
  const send = useRequestMovement()
  const [checking, setChecking] = useState<MovementInput>()
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: { type: 'deposit' as MovementInput['type'], client_id: clientId, matter_id: matterId, amount: '', date: dubaiToday(), reason: '', reference: '', invoice_id: '' },
  })
  const [type, matter] = useWatch({ control: form.control, name: ['type', 'matter_id'] })
  const payable = usePayable(matter)
  const clients = useClients({ per_page: 100, sort: 'name' })
  const matters = useMatters({ per_page: 100, client: checking?.client_id })
  const client = clients.data?.data.find((row) => row.id === checking?.client_id)
  const checkedMatter = matters.data?.data.find((row) => row.id === checking?.matter_id)
  const isDeposit = checking?.type === 'deposit'
  return (
    <FormProvider {...form}>
      <FormDialog
        title={t('movement.new')}
        submit={t('movement.review')}
        dirty={form.formState.isDirty}
        pending={false}
        onSubmit={(event) => void form.handleSubmit(setChecking)(event)}
        onClose={onClose}
      >
        <FundsNotice />
        <ChoiceField name="type" label={t('fields.type')} options={REQUEST_TYPES.map((value) => ({ value, label: t(`type.${value}`), hint: t(`typeHint.${value}`) }))} />
        <div className="grid gap-4 sm:grid-cols-2">
          <ClientMatterFields />
          {type === 'transfer' && (
            <div className="sm:col-span-2">
              <TextField name="invoice_id" label={t('fields.invoice')} hint={t('movement.invoiceHint')} script="code" list={listId} />
              <datalist id={listId}>
                {(payable.data?.invoices ?? []).map((invoice) => (
                  <option key={invoice.id} value={invoice.id}>{t('movement.invoiceBalance', { number: invoice.id, amount: format.money(invoice.balance) })}</option>
                ))}
              </datalist>
            </div>
          )}
          <MoneyField
            name="amount"
            label={t('fields.amount')}
            hint={type !== 'deposit' && payable.data ? t('movement.availableNow', { amount: `\u2066${format.money(payable.data.available)}\u2069` }) : undefined}
          />
          <TextField name="date" label={t('fields.date')} type="date" script="code" />
        </div>
        <TextField name="reference" label={t('fields.reference')} script="code" />
        <TextAreaField name="reason" label={t('fields.reason')} />
      </FormDialog>
      {checking && (
        <ActionDialog
          title={t('movement.confirmTitle')}
          description={t(isDeposit ? 'movement.confirmDeposit' : 'movement.confirmOut')}
          confirm={t(`movement.confirm.${checking.type}`)}
          facts={[
            { label: t('fields.type'), value: t(`type.${checking.type}`) },
            { label: t('fields.client'), value: client ? format.text(client.name) : <Ref>{checking.client_id}</Ref> },
            { label: t('fields.matter'), value: checkedMatter ? <MatterName matter={{ restricted: false, id: checkedMatter.id, title: checkedMatter.title }} /> : <Ref>{checking.matter_id}</Ref> },
            ...(checking.type === 'transfer' ? [{ label: t('fields.invoice'), value: <Ref>{checking.invoice_id}</Ref> }] : []),
            { label: t('fields.amount'), value: <Money value={checking.amount} /> },
          ]}
          onConfirm={async () => {
            try {
              await send.mutateAsync(checking)
              toast.success(t(isDeposit ? 'movement.posted' : 'movement.requested'))
              onClose()
            } catch (failure) {
              // The reason belongs next to its field, so the form comes back into view.
              if (!applyServerErrors(form, failure)) throw failure
            }
          }}
          onClose={() => setChecking(undefined)}
        />
      )}
    </FormProvider>
  )
}
