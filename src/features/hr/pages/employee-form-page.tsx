import { zodResolver } from '@hookform/resolvers/zod'
import { FormProvider, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'
import { FieldGroup, SelectField, TextField } from '@/components/common/fields'
import { FormPage } from '@/components/common/form-page'
import { PageHeader } from '@/components/common/page-header'
import { QueryView } from '@/components/common/states'
import { useUnsavedChanges } from '@/components/common/use-unsaved-changes'
import { RowsSkeleton } from '@/components/common/widget'
import { COUNTRIES } from '@/lib/countries'
import { useFormat } from '@/lib/use-format'
import { useSubmit } from '@/lib/use-submit'
import { message, optionalDate, optionalEmail, phone, requiredDate, requiredText, text } from '@/lib/validation'
import { useEmployee, useLinkableUsers, useSaveEmployee } from '../hooks'
import { DEPARTMENTS, type Employee } from '../types'

const OWN = ['name_en', 'name_ar', 'title_en', 'title_ar', 'email'] as const
const schema = z
  .object({
    user_id: text, name_en: text, name_ar: text, title_en: text, title_ar: text, email: optionalEmail, department: requiredText, nationality: requiredText, phone,
    joined_on: requiredDate, left_on: optionalDate, emergency_contact: text,
  })
  .superRefine((values, context) => {
    // With an account these come from the account.
    if (values.user_id) return
    for (const path of OWN) if (!values[path]) context.addIssue({ code: 'custom', path: [path], message: message('required') })
  })

export function EmployeeFormPage() {
  const { id } = useParams()
  return id ? <EditEmployee id={id} /> : <EmployeeForm />
}

function EditEmployee({ id }: { id: string }) {
  return <QueryView page query={useEmployee(id)} skeleton={<RowsSkeleton />}>{(employee) => <EmployeeForm employee={employee} />}</QueryView>
}

function EmployeeForm({ employee }: { employee?: Employee }) {
  const { t } = useTranslation('hr')
  const format = useFormat()
  const navigate = useNavigate()
  const accounts = useLinkableUsers(!employee)
  const save = useSaveEmployee(employee?.id)
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      user_id: employee?.account?.id ?? '', name_en: employee?.name.en ?? '', name_ar: employee?.name.ar ?? '', title_en: employee?.title.en ?? '', title_ar: employee?.title.ar ?? '',
      email: employee?.email ?? '', department: employee?.department ?? '', nationality: employee?.nationality ?? '', phone: employee?.phone ?? '',
      joined_on: employee?.joined_on ?? '', left_on: employee?.left_on ?? '', emergency_contact: employee?.emergency_contact ?? '',
    },
  })
  const account = useWatch({ control: form.control, name: 'user_id' })
  const { allowLeave, prompt } = useUnsavedChanges(form.formState.isDirty)
  const { error, submit, pending } = useSubmit(form, async (values) => {
    const saved = await save.mutateAsync(values)
    allowLeave()
    toast.success(t('employee.saved'))
    void navigate(`/hr/employees/${saved.id}`)
  })
  const countries = COUNTRIES.map((value) => ({ value, label: format.country(value) })).sort((a, b) => a.label.localeCompare(b.label, format.language))
  return (
    <FormProvider {...form}>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
        <PageHeader title={t(employee ? 'employee.edit' : 'employees.new')} description={employee && format.text(employee.name)} />
        <FormPage submit={t('employee.save')} cancelTo={employee ? `/hr/employees/${employee.id}` : '/hr'} pending={pending} error={error} onSubmit={submit}>
          <FieldGroup title={t('employee.personal')} description={!employee || account ? t('employee.accountHint') : undefined}>
            {!employee && (
              <SelectField
                name="user_id"
                label={t('fields.account')}
                optional
                className="sm:col-span-2"
                options={(accounts.data ?? []).map(({ id, name }) => ({ value: id, label: format.text(name) }))}
              />
            )}
            {!account && (
              <>
                <TextField name="name_en" label={t('fields.nameEn')} script="english" />
                <TextField name="name_ar" label={t('fields.nameAr')} script="arabic" />
                <TextField name="title_en" label={t('fields.titleEn')} script="english" />
                <TextField name="title_ar" label={t('fields.titleAr')} script="arabic" />
                <TextField name="email" label={t('fields.email')} type="email" script="code" />
              </>
            )}
            <TextField name="phone" label={t('fields.phone')} type="tel" script="code" />
            <SelectField name="nationality" label={t('fields.nationality')} options={countries} />
            <TextField name="emergency_contact" label={t('fields.emergency')} optional />
          </FieldGroup>
          <FieldGroup title={t('employee.work')}>
            <SelectField name="department" label={t('fields.department')} options={DEPARTMENTS.map((value) => ({ value, label: t(`department.${value}`) }))} />
            <TextField name="joined_on" label={t('fields.joined')} type="date" script="code" />
            <TextField name="left_on" label={t('fields.left')} hint={t('employee.leftHint')} type="date" script="code" optional />
          </FieldGroup>
        </FormPage>
        {prompt}
      </div>
    </FormProvider>
  )
}
