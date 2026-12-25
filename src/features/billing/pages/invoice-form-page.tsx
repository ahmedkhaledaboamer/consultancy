import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { FormProvider, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { FieldGroup, SelectField, TextAreaField, TextField } from '@/components/common/fields'
import { PageHeader } from '@/components/common/page-header'
import { Spinner } from '@/components/common/spinner'
import { QueryView } from '@/components/common/states'
import { useUnsavedChanges } from '@/components/common/use-unsaved-changes'
import { RowsSkeleton } from '@/components/common/widget'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { ClientMatterFields } from '@/features/matters/components/matter-fields'
import { applyServerErrors } from '@/lib/form-errors'
import { dubaiToday } from '@/lib/today'
import { useApiErrorMessage } from '@/lib/use-form-errors'
import { useFormat } from '@/lib/use-format'
import { LineEditor } from '../components/line-editor'
import { useBillingSettings, useInvoice, useSaveInvoice } from '../hooks'
import { invoiceSchema, lineFromSaved } from '../schemas'
import { PAYMENT_METHODS, type Invoice } from '../types'

export function NewInvoicePage() {
  return (
    <QueryView page query={useBillingSettings()} skeleton={<RowsSkeleton />}>
      {(settings) => <InvoiceForm terms={String(settings.payment_terms_days)} />}
    </QueryView>
  )
}

export function EditInvoicePage() {
  const id = useParams().id!
  return (
    <QueryView page query={useInvoice(id)} skeleton={<RowsSkeleton />}>
      {(invoice) => invoice.can.edit
        ? <InvoiceForm invoice={invoice} terms={String(invoice.payment_terms_days)} />
        : <Navigate to={`/billing/invoices/${id}`} replace />}
    </QueryView>
  )
}

function InvoiceForm({ invoice, terms }: { invoice?: Invoice; terms: string }) {
  const { t } = useTranslation(['billing', 'common'])
  const format = useFormat()
  const navigate = useNavigate()
  const errorMessage = useApiErrorMessage()
  const [params] = useSearchParams()
  const save = useSaveInvoice(invoice?.id)
  const [error, setError] = useState<string>()
  const form = useForm({
    resolver: zodResolver(invoiceSchema),
    defaultValues: {
      client_id: invoice?.client.id ?? params.get('client') ?? '',
      matter_id: invoice?.matter.id ?? params.get('matter') ?? '',
      supply_date: invoice?.supply_date ?? dubaiToday(),
      payment_terms_days: terms,
      payment_means: invoice?.payment_means ?? 'bank_transfer',
      notes: invoice ? format.text(invoice.notes) : '',
      lines: (invoice?.lines ?? []).map((line) => lineFromSaved(line, format.text)),
    },
  })
  const { allowLeave, prompt } = useUnsavedChanges(form.formState.isDirty)
  const submit = form.handleSubmit(async (values) => {
    setError(undefined)
    try {
      const saved = await save.mutateAsync(values)
      allowLeave()
      toast.success(t('invoice.saved'))
      void navigate(`/billing/invoices/${saved.id}`)
    } catch (failure) {
      applyServerErrors(form, failure)
      setError(errorMessage(failure))
    }
  }, () => setError(t('common:states.fixErrors')))
  return (
    <FormProvider {...form}>
      <form noValidate onSubmit={(event) => void submit(event)} className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
        <PageHeader title={t(invoice ? 'invoice.editTitle' : 'invoice.new')} description={invoice?.id} />
        {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
        <FieldGroup title={t('invoice.details')}>
          {/* Time, expenses and agreed fees belong to one matter, so they leave with it. */}
          <ClientMatterFields onMatterChange={() => form.setValue('lines', form.getValues('lines').filter((line) => line.kind === 'other'))} />
          <TextField name="supply_date" label={t('fields.supply')} hint={t('fields.supplyHint')} type="date" script="code" />
          <TextField name="payment_terms_days" label={t('fields.terms')} script="code" inputMode="numeric" />
          <SelectField
            name="payment_means"
            label={t('fields.paymentMeans')}
            hint={t('fields.paymentMeansHint')}
            options={PAYMENT_METHODS.map((value) => ({ value, label: t(`method.${value}`) }))}
          />
          <TextAreaField name="notes" label={t('fields.notes')} optional className="sm:col-span-2" />
        </FieldGroup>
        <LineEditor documentId={invoice?.id} billable />
        <div className="flex justify-end gap-2">
          <Button asChild variant="outline"><Link to={invoice ? `/billing/invoices/${invoice.id}` : '/billing'}>{t('common:actions.cancel')}</Link></Button>
          <Button type="submit" disabled={form.formState.isSubmitting}>{form.formState.isSubmitting && <Spinner />}{t('invoice.saveDraft')}</Button>
        </div>
        {prompt}
      </form>
    </FormProvider>
  )
}
