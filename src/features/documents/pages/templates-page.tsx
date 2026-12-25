import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { FormProvider, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'
import { SelectField, TextField } from '@/components/common/fields'
import { Note } from '@/components/common/note'
import { PageHeader } from '@/components/common/page-header'
import { Spinner } from '@/components/common/spinner'
import { EmptyState, QueryView } from '@/components/common/states'
import { RowsSkeleton, Widget } from '@/components/common/widget'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { ClientMatterFields } from '@/features/matters/components/matter-fields'
import { env } from '@/lib/env'
import { dubaiToday } from '@/lib/today'
import { applyServerErrors } from '@/lib/form-errors'
import { useApiErrorMessage } from '@/lib/use-form-errors'
import { useFormat } from '@/lib/use-format'
import { requiredDate, requiredText } from '@/lib/validation'
import { useCreateFromTemplate, useTemplatePreview, useTemplates } from '../hooks'

const schema = z.object({ template: requiredText, client_id: requiredText, matter_id: requiredText, date: requiredDate })

export function TemplatesPage() {
  const { t } = useTranslation('documents')
  const format = useFormat()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const templates = useTemplates()
  const create = useCreateFromTemplate()
  const errorMessage = useApiErrorMessage()
  const [error, setError] = useState<string>()
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: { template: '', client_id: params.get('client') ?? '', matter_id: params.get('matter') ?? '', date: dubaiToday() },
  })
  const [template, client_id, matter_id, date] = useWatch({ control: form.control, name: ['template', 'client_id', 'matter_id', 'date'] })
  const preview = useTemplatePreview(template, { client_id, matter_id, date })
  const chosen = templates.data?.find((item) => item.id === template)

  const submit = form.handleSubmit(async ({ template: id, ...input }) => {
    setError(undefined)
    try {
      const document = await create.mutateAsync({ id, ...input })
      toast.success(t('templates.created'))
      void navigate(`/documents/${document.id}`)
    } catch (failure) {
      if (!applyServerErrors(form, failure)) setError(errorMessage(failure))
    }
  })

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <PageHeader title={t('templates.title')} description={t('templates.description')} />
      <div className="grid items-start gap-4 lg:grid-cols-[22rem_minmax(0,1fr)] lg:gap-6">
        <FormProvider {...form}>
          <form noValidate onSubmit={(event) => void submit(event)} className="grid gap-4 rounded-lg border bg-card p-4">
            {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
            <SelectField
              name="template"
              label={t('templates.template')}
              hint={chosen && format.text(chosen.description)}
              options={(templates.data ?? []).map(({ id, name }) => ({ value: id, label: format.text(name) }))}
            />
            <ClientMatterFields openOnly />
            <TextField name="date" label={t('templates.date')} type="date" script="code" />
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting && <Spinner />}
              {t('templates.create')}
            </Button>
          </form>
        </FormProvider>
        <Widget title={t('templates.preview')} description={[env.isMocked('documents') && t('templates.sample'), t('templates.review')].filter(Boolean).join(' ')}>
          {template === '' ? (
            <EmptyState title={t('templates.choose')} className="border-t py-16" />
          ) : (
            <QueryView query={preview} skeleton={<RowsSkeleton />}>
              {(data) => {
                const missing = data.fields.filter((field) => field.value === null).map((field) => format.text(field.label))
                return (
                  <div className="border-t">
                    {missing.length > 0 && (
                      <div className="px-4 pt-4"><Note tone="warning">{t('templates.missing', { fields: missing.join(format.isRtl ? '، ' : ', ') })}</Note></div>
                    )}
                    <article dir={data.language === 'ar' ? 'rtl' : 'ltr'} lang={data.language} className="mx-auto grid max-w-2xl gap-3 p-4 leading-relaxed sm:p-8">
                      <h3 className="text-lg font-semibold">{data.title}</h3>
                      {data.paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
                    </article>
                    <dl aria-label={t('templates.fields')} className="grid gap-x-6 gap-y-2 border-t p-4 text-sm sm:grid-cols-2">
                      {data.fields.map((field) => (
                        <div key={field.key} className="flex justify-between gap-3">
                          <dt className="text-muted-foreground">{format.text(field.label)}</dt>
                          <dd className="text-end font-medium">{field.value ? <bdi>{field.value}</bdi> : <span className="text-warning">{t('templates.empty')}</span>}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )
              }}
            </QueryView>
          )}
        </Widget>
      </div>
    </div>
  )
}
