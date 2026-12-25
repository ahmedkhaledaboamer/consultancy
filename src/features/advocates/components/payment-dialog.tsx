import { zodResolver } from '@hookform/resolvers/zod'
import { FormProvider, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { MoneyField, SelectField, TextField } from '@/components/common/fields'
import { FormDialog } from '@/components/common/form-dialog'
import { todayInDubai } from '@/lib/dubai-time'
import { useFormat } from '@/lib/use-format'
import { useSubmit } from '@/lib/use-submit'
import { useAddPayment } from '../hooks'
import { paymentSchema } from '../schemas'
import { PAYMENT_METHODS, type FeeAgreementRow } from '../types'

export function PaymentDialog({ agreement, onClose }: { agreement: FeeAgreementRow; onClose: () => void }) {
  const { t } = useTranslation('advocates')
  const format = useFormat()
  const pay = useAddPayment(agreement.id)
  const form = useForm({
    resolver: zodResolver(paymentSchema),
    defaultValues: { amount: '', paid_on: todayInDubai(), method: 'bank_transfer', reference: '' },
  })
  const { error, submit, pending } = useSubmit(form, async (values) => {
    await pay.mutateAsync(values)
    toast.success(t('payment.saved'))
    onClose()
  })
  return (
    <FormProvider {...form}>
      <FormDialog
        title={t('payment.title', { name: format.text(agreement.advocate.name) })}
        description={t('payment.description', { amount: `\u2066${format.money(agreement.totals.outstanding)}\u2069` })}
        submit={t('payment.save')}
        dirty={form.formState.isDirty}
        pending={pending}
        error={error}
        onSubmit={submit}
        onClose={onClose}
      >
        <MoneyField name="amount" label={t('payment.amount')} />
        <TextField name="paid_on" label={t('payment.date')} type="date" script="code" />
        <SelectField
          name="method"
          label={t('payment.method')}
          options={PAYMENT_METHODS.map((value) => ({ value, label: t(`method.${value}`) }))}
        />
        <TextField name="reference" label={t('payment.reference')} script="code" />
      </FormDialog>
    </FormProvider>
  )
}
