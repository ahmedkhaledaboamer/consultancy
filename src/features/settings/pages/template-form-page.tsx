import { zodResolver } from '@hookform/resolvers/zod'
import { FormProvider, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'
import { FieldGroup, SelectField, TextAreaField, TextField } from '@/components/common/fields'
import { FormPage } from '@/components/common/form-page'
import { Ref } from '@/components/common/money'
import { PageHeader } from '@/components/common/page-header'
import { QueryView } from '@/components/common/states'
import { useUnsavedChanges } from '@/components/common/use-unsaved-changes'
import { RowsSkeleton, Widget } from '@/components/common/widget'
import type { LocalizedText } from '@/lib/types'
import { useFormat } from '@/lib/use-format'
import { useSubmit } from '@/lib/use-submit'
import { requiredText } from '@/lib/validation'
import { useSaveTemplate, useSettingsTemplate, useSettingsTemplates } from '../hooks'
import type { TemplateDetail } from '../types'

const schema = z.object({
  name_en: requiredText, name_ar: requiredText, description_en: requiredText, description_ar: requiredText, category: requiredText, language: requiredText, title: requiredText,
  text: requiredText,
})

export function TemplateFormPage() {
  const { id } = useParams()
  return id ? <EditTemplate id={id} /> : <NewTemplate />
}

function NewTemplate() {
  return <QueryView page query={useSettingsTemplates()} skeleton={<RowsSkeleton />}>{(list) => <TemplateForm fields={list.meta.fields} />}</QueryView>
}

function EditTemplate({ id }: { id: string }) {
  return <QueryView page query={useSettingsTemplate(id)} skeleton={<RowsSkeleton />}>{(template) => <TemplateForm template={template} fields={template.fields} />}</QueryView>
}

function TemplateForm({ template, fields }: { template?: TemplateDetail; fields: { key: string; label: LocalizedText }[] }) {
  const { t } = useTranslation(['settings', 'documents'])
  const format = useFormat()
  const navigate = useNavigate()
  const save = useSaveTemplate(template?.id)
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      name_en: template?.name.en ?? '', name_ar: template?.name.ar ?? '', description_en: template?.description.en ?? '', description_ar: template?.description.ar ?? '',
      category: template?.category ?? '', language: template?.language ?? '', title: template?.title ?? '', text: template?.paragraphs.join('\n\n') ?? '',
    },
  })
  const language = useWatch({ control: form.control, name: 'language' })
  const { allowLeave, prompt } = useUnsavedChanges(form.formState.isDirty)
  const { error, submit, pending } = useSubmit(form, async (values) => {
    await save.mutateAsync(values)
    allowLeave()
    toast.success(t('templates.saved'))
    void navigate('/settings?tab=templates')
  })
  return (
    <FormProvider {...form}>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
        <PageHeader title={t(template ? 'templates.editTitle' : 'templates.new')} description={t('templates.note')} />
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 xl:grid-cols-[minmax(0,56rem)_minmax(16rem,1fr)]">
          <FormPage submit={t('templates.save')} cancelTo="/settings?tab=templates" pending={pending} error={error} onSubmit={submit}>
            <FieldGroup title={t('templates.details')}>
              <TextField name="name_en" label={t('templates.nameEn')} script="english" />
              <TextField name="name_ar" label={t('templates.nameAr')} script="arabic" />
              <TextField name="description_en" label={t('templates.descriptionEn')} script="english" />
              <TextField name="description_ar" label={t('templates.descriptionAr')} script="arabic" />
              <SelectField name="category" label={t('templates.category')} options={(['contract', 'correspondence', 'other'] as const).map((value) => ({ value, label: t(`documents:category.${value}`) }))} />
              <SelectField name="language" label={t('templates.language')} options={(['en', 'ar'] as const).map((value) => ({ value, label: t(`templates.languages.${value}`) }))} />
            </FieldGroup>
            <FieldGroup title={t('templates.text')}>
              <TextField name="title" label={t('templates.docTitle')} script={language === 'ar' ? 'arabic' : language === 'en' ? 'english' : undefined} className="sm:col-span-2" />
              <TextAreaField name="text" label={t('templates.body')} hint={t('templates.bodyHint')} className="sm:col-span-2 [&_textarea]:min-h-96" />
            </FieldGroup>
          </FormPage>
          <Widget title={t('templates.fields')} description={t('templates.fieldsHint')}>
            <dl className="divide-y border-t text-sm">
              {fields.map((field) => (
                <div key={field.key} className="flex flex-wrap justify-between gap-x-4 gap-y-1 px-4 py-2">
                  <dt>{format.text(field.label)}</dt>
                  <dd><code className="rounded bg-muted px-1.5 py-0.5 text-xs"><Ref>{`{{${field.key}}}`}</Ref></code></dd>
                </div>
              ))}
            </dl>
          </Widget>
        </div>
        {prompt}
      </div>
    </FormProvider>
  )
}
