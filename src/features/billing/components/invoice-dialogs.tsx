import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { FormProvider, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { ActionDialog } from '@/components/common/action-dialog'
import { MoneyField, SelectField, TextAreaField, TextField } from '@/components/common/fields'
import { FormDialog } from '@/components/common/form-dialog'
import { Money, Ref } from '@/components/common/money'
import { applyServerErrors } from '@/lib/form-errors'
import { dubaiToday } from '@/lib/today'
import { useDebounced } from '@/lib/use-debounced'
import { useFormSubmit } from '@/lib/use-form-submit'
import { useFormat } from '@/lib/use-format'
import { isMoney, money, optionalMoney, reason, requiredDate, requiredText } from '@/lib/validation'
import { useCreditInvoice, usePreview, useRecordPayment } from '../hooks'
import { CREDIT_KINDS, PAYMENT_METHODS, type Invoice, type PaymentMethod } from '../types'
import { TotalsList } from './totals'

const paymentSchema = z.object({ amount: money, paid_on: requiredDate, method: requiredText, reference: requiredText })

export function PaymentDialog({ invoice, onClose }: { invoice: Invoice; onClose: () => void }) {
  const { t } = useTranslation('billing')
  const format = useFormat()
  const pay = useRecordPayment(invoice.id)
  const form = useForm({
    resolver: zodResolver(paymentSchema),
    defaultValues: { amount: '', paid_on: dubaiToday(), method: '', reference: '' },
  })
  const dialog = useFormSubmit(
    form,
    async (values) => {
      await pay.mutateAsync({ ...values, method: values.method as PaymentMethod })
      toast.success(t('payment.saved'))
    },
    onClose,
  )
  return (
    <FormProvider {...form}>
      <FormDialog
        title={t('payment.title')}
        description={t('payment.description', { client: format.text(invoice.client.name), number: `\u2066${invoice.id}\u2069`, balance: `\u2066${format.money(invoice.balance)}\u2069` })}
        submit={t('payment.save')}
        {...dialog}
        onClose={onClose}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <MoneyField name="amount" label={t('fields.amount')} />
          <TextField name="paid_on" label={t('fields.paidOn')} type="date" script="code" />
          <SelectField name="method" label={t('fields.method')} options={PAYMENT_METHODS.map((value) => ({ value, label: t(`method.${value}`) }))} />
          <TextField name="reference" label={t('fields.reference')} hint={t('payment.referenceHint')} script="code" />
        </div>
        <p className="text-sm text-muted-foreground">{t('payment.fundsHint')}</p>
      </FormDialog>
    </FormProvider>
  )
}

const creditSchema = z.object({ kind: requiredText, occurred_on: requiredDate, reason, lines: z.array(z.object({ line_id: z.string(), net: optionalMoney })) })
type CreditForm = z.infer<typeof creditSchema>

/** Asks for the amounts, shows what the API makes of them, and issues only after a second look. */
export function CreditDialog({ invoice, onClose }: { invoice: Invoice; onClose: () => void }) {
  const { t } = useTranslation('billing')
  const format = useFormat()
  const credit = useCreditInvoice(invoice.id)
  const [error, setError] = useState<string>()
  const [confirming, setConfirming] = useState<CreditForm>()
  const form = useForm({
    resolver: zodResolver(creditSchema),
    defaultValues: { kind: '', occurred_on: '', reason: '', lines: invoice.lines.map((line) => ({ line_id: line.id, net: '' })) },
  })
  const settled = JSON.parse(useDebounced(JSON.stringify(useWatch({ control: form.control, name: 'lines' })), 300)) as CreditForm['lines']
  const filled = settled.some((line) => line.net) && settled.every((line) => isMoney(line.net.trim()))
  const preview = usePreview({ credit_invoice_id: invoice.id, lines: settled }, filled)
  const review = form.handleSubmit((values) => {
    if (!values.lines.some((line) => line.net)) return setError(t('credit.nothing'))
    setError(undefined)
    setConfirming(values)
  })
  return (
    <FormProvider {...form}>
      <FormDialog
        title={t('credit.title')}
        description={t('credit.description', { number: `\u2066${invoice.id}\u2069` })}
        submit={t('credit.review')}
        dirty={form.formState.isDirty}
        pending={false}
        error={error}
        onSubmit={(event) => void review(event)}
        onClose={onClose}
      >
        <SelectField name="kind" label={t('credit.kindLabel')} options={CREDIT_KINDS.map((value) => ({ value, label: t(`credit.kind.${value}`) }))} />
        <TextField name="occurred_on" label={t('credit.occurred')} hint={t('credit.occurredHint')} type="date" script="code" />
        <TextAreaField name="reason" label={t('fields.reason')} />
        <ol className="divide-y rounded-lg border">
          {invoice.lines.map((line, index) => (
            <li key={line.id} className="grid gap-2 p-3 text-sm">
              <p>{format.number(index + 1)}. <bdi>{line.description && format.text(line.description)}</bdi></p>
              <p className="flex justify-between gap-3 text-muted-foreground">{t('credit.lineNet')} <Money value={line.net} /></p>
              <MoneyField name={`lines.${index}.net`} label={t('credit.of', { number: index + 1 })} optional />
            </li>
          ))}
        </ol>
        {filled && preview.data && <TotalsList totals={preview.data.totals} />}
      </FormDialog>
      {confirming && (
        <ActionDialog
          title={t('credit.confirmTitle')}
          description={t('credit.confirmDescription')}
          confirm={t('credit.save')}
          facts={[
            { label: t('fields.client'), value: format.text(invoice.client.name) },
            { label: t('fields.invoice'), value: <Ref>{invoice.id}</Ref> },
            { label: t('credit.kindLabel'), value: CREDIT_KINDS.filter((value) => value === confirming.kind).map((value) => t(`credit.kind.${value}`)) },
            { label: t('credit.occurred'), value: format.date(confirming.occurred_on) },
            ...(preview.data ? [{ label: t('totals.total'), value: <Money value={preview.data.totals.total} /> }] : []),
          ]}
          onConfirm={async () => {
            try {
              await credit.mutateAsync(confirming)
              toast.success(t('credit.saved'))
              onClose()
            } catch (failure) {
              // Field errors belong next to their fields, so the form comes back into view.
              if (!applyServerErrors(form, failure)) throw failure
            }
          }}
          onClose={() => setConfirming(undefined)}
        />
      )}
    </FormProvider>
  )
}
