import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { FormProvider, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { FieldGroup, TextAreaField, TextField } from '@/components/common/fields'
import { PageHeader } from '@/components/common/page-header'
import { Spinner } from '@/components/common/spinner'
import { QueryView } from '@/components/common/states'
import { useUnsavedChanges } from '@/components/common/use-unsaved-changes'
import { RowsSkeleton } from '@/components/common/widget'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { ClientMatterFields } from '@/features/matters/components/matter-fields'
import { applyServerErrors } from '@/lib/form-errors'
import { useApiErrorMessage } from '@/lib/use-form-errors'
import { useFormat } from '@/lib/use-format'
import { LineEditor } from '../components/line-editor'
import { useQuotation, useSaveQuotation } from '../hooks'
import { lineFromSaved, quotationSchema } from '../schemas'
import type { Quotation } from '../types'

export const NewQuotationPage = () => <QuotationForm />

export function EditQuotationPage() {
  const id = useParams().id!
  return (
    <QueryView page query={useQuotation(id)} skeleton={<RowsSkeleton />}>
      {(quotation) => (quotation.can.edit ? <QuotationForm quotation={quotation} /> : <Navigate to={`/billing/quotations/${id}`} replace />)}
    </QueryView>
  )
}

function QuotationForm({ quotation }: { quotation?: Quotation }) {
  const { t } = useTranslation(['billing', 'common'])
  const format = useFormat()
  const navigate = useNavigate()
  const errorMessage = useApiErrorMessage()
  const save = useSaveQuotation(quotation?.id)
  const [error, setError] = useState<string>()
  const form = useForm({
    resolver: zodResolver(quotationSchema),
    defaultValues: {
      client_id: quotation?.client.id ?? '',
      matter_id: quotation?.matter.id ?? '',
      title: quotation?.title ? format.text(quotation.title) : '',
      valid_until: quotation?.valid_until ?? '',
      notes: quotation ? format.text(quotation.notes) : '',
      lines: (quotation?.lines ?? []).map((line) => lineFromSaved(line, format.text)),
    },
  })
  const { allowLeave, prompt } = useUnsavedChanges(form.formState.isDirty)
  const submit = form.handleSubmit(async (values) => {
    setError(undefined)
    try {
      const saved = await save.mutateAsync(values)
      allowLeave()
      toast.success(t('quotation.saved'))
      void navigate(`/billing/quotations/${saved.id}`)
    } catch (failure) {
      applyServerErrors(form, failure)
      setError(errorMessage(failure))
    }
  }, () => setError(t('common:states.fixErrors')))
  return (
    <FormProvider {...form}>
      <form noValidate onSubmit={(event) => void submit(event)} className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
        <PageHeader title={t(quotation ? 'quotation.editTitle' : 'quotation.new')} description={quotation?.id} />
        {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
        <FieldGroup title={t('invoice.details')}>
          <ClientMatterFields openOnly />
          <TextField name="title" label={t('fields.title')} />
          <TextField name="valid_until" label={t('fields.validUntil')} type="date" script="code" />
          <TextAreaField name="notes" label={t('fields.notes')} optional className="sm:col-span-2" />
        </FieldGroup>
        <LineEditor documentId={quotation?.id} billable={false} />
        <div className="flex justify-end gap-2">
          <Button asChild variant="outline"><Link to={quotation ? `/billing/quotations/${quotation.id}` : '/billing?tab=quotations'}>{t('common:actions.cancel')}</Link></Button>
          <Button type="submit" disabled={form.formState.isSubmitting}>{form.formState.isSubmitting && <Spinner />}{t('quotation.save')}</Button>
        </div>
        {prompt}
      </form>
    </FormProvider>
  )
}
