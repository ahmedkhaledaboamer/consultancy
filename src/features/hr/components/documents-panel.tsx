import { zodResolver } from '@hookform/resolvers/zod'
import { DownloadIcon, PencilIcon, PlusIcon } from 'lucide-react'
import { useState } from 'react'
import { FormProvider, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'
import { SelectField, TextField } from '@/components/common/fields'
import { FileField } from '@/components/common/file-field'
import { FilterBar, FilterSelect, MobileSort, SearchBox } from '@/components/common/filter-bar'
import { FormDialog } from '@/components/common/form-dialog'
import { Ref } from '@/components/common/money'
import { ServerTable } from '@/components/common/server-table'
import type { DataColumn } from '@/components/common/table-columns'
import { Button } from '@/components/ui/button'
import { useCan } from '@/features/auth/hooks'
import { useDownload } from '@/lib/use-download'
import { useFormSubmit } from '@/lib/use-form-submit'
import { useFormat } from '@/lib/use-format'
import { useList } from '@/lib/use-list-state'
import { optionalDate, requiredDate, requiredText } from '@/lib/validation'
import { hrApi } from '../api'
import { useEmployeeDocuments, useSaveEmployeeDocument } from '../hooks'
import { EMPLOYEE_DOCUMENT_TYPES, EXPIRY_STATES, type EmployeeDocument } from '../types'
import { ExpiryText } from './hr-badges'

const FILTERS = ['search', 'type', 'state'] as const

/** Passports, visas and other papers of everybody, or of one employee, the soonest to end first. */
export function EmployeeDocumentsPanel({ employeeId }: { employeeId?: string }) {
  const { t } = useTranslation('hr')
  const format = useFormat()
  const can = useCan()
  const { filters, sort = 'expires_on', page, filtered, set, reset } = useList(FILTERS, employeeId !== undefined)
  const [editing, setEditing] = useState<EmployeeDocument | 'new'>()
  const query = useEmployeeDocuments({ ...filters, employee: employeeId, sort, page })
  const warningDays = (query.data?.meta as { warning_days?: number } | undefined)?.warning_days
  const columns: DataColumn<EmployeeDocument>[] = [
    ...(employeeId ? [] : [{
      id: 'employee', meta: { label: t('fields.employee') }, enableSorting: true,
      cell: ({ row: { original } }) => <Link to={`/hr/employees/${original.employee.id}?tab=documents`} className="font-medium text-primary underline-offset-4 hover:underline">{format.text(original.employee.name)}</Link>,
    }] satisfies DataColumn<EmployeeDocument>[]),
    { id: 'type', meta: { label: t('fields.type') }, enableSorting: true, cell: ({ row }) => t(`document.types.${row.original.type}`) },
    { id: 'number', meta: { label: t('fields.number') }, enableSorting: false, cell: ({ row }) => <Ref>{row.original.number}</Ref> },
    { id: 'expires_on', meta: { label: t('fields.expires') }, enableSorting: true, cell: ({ row }) => format.date(row.original.expires_on) },
    { id: 'state', meta: { label: t('fields.status') }, enableSorting: false, cell: ({ row }) => <ExpiryText expiry={row.original.expiry} /> },
    ...(can('hr.manage') ? [{
      id: 'actions', meta: { label: t('fields.file') }, enableSorting: false,
      cell: ({ row: { original } }) => {
        const text = { type: t(`document.types.${original.type}`), name: format.text(original.employee.name) }
        return (
          <span className="inline-flex items-center gap-1">
            {original.file && <DownloadButton label={t('document.download', text)} document={original} />}
            {original.can_edit && <Button variant="ghost" size="icon-sm" aria-label={t('document.edit', text)} onClick={() => setEditing(original)}><PencilIcon /></Button>}
          </span>
        )
      },
    }] satisfies DataColumn<EmployeeDocument>[] : []),
  ]
  return (
    <section aria-label={t(employeeId ? 'tabs.papers' : 'tabs.documents')} className="min-w-0 rounded-lg border bg-card">
      <FilterBar filtered={filtered} onReset={reset}>
        {!employeeId && <SearchBox label={t('document.search')} value={filters.search} onChange={(search) => set({ search })} />}
        <FilterSelect label={t('fields.type')} all={t('document.allTypes')} value={filters.type} options={EMPLOYEE_DOCUMENT_TYPES.map((value) => ({ value, label: t(`document.types.${value}`) }))} onChange={(type) => set({ type })} />
        <FilterSelect label={t('fields.status')} all={t('document.allStates')} value={filters.state} options={EXPIRY_STATES.map((value) => ({ value, label: t(`document.state.${value}`) }))} onChange={(state) => set({ state })} />
        <MobileSort value={sort} options={columns.filter((column) => column.enableSorting).map((column) => ({ value: column.id, label: column.meta.label }))} onChange={(next) => set({ sort: next })} />
        {employeeId && can('hr.manage') && <Button className="ms-auto" onClick={() => setEditing('new')}><PlusIcon />{t('document.new')}</Button>}
      </FilterBar>
      <ServerTable label={t(employeeId ? 'tabs.papers' : 'tabs.documents')} query={query} columns={columns} sort={sort} empty={t('document.empty')} onChange={set} />
      <p className="border-t px-4 py-2.5 text-sm text-muted-foreground">
        {warningDays !== undefined && t('document.warningDays', { days: format.number(warningDays) })} {!can('hr.manage') && t('document.masked')}
      </p>
      {editing && <DocumentDialog employeeId={editing === 'new' ? employeeId! : editing.employee.id} document={editing === 'new' ? undefined : editing} onClose={() => setEditing(undefined)} />}
    </section>
  )
}

function DownloadButton({ label, document }: { label: string; document: EmployeeDocument }) {
  const { busy, download } = useDownload()
  const save = () => void download(hrApi.documentFile(document.id), document.file!.file_name)
  return <Button variant="ghost" size="icon-sm" disabled={busy} aria-label={label} onClick={save}><DownloadIcon /></Button>
}

const schema = z.object({ type: requiredText, number: requiredText, issued_on: optionalDate, expires_on: requiredDate, file: z.instanceof(File).nullable() })

function DocumentDialog({ employeeId, document, onClose }: { employeeId: string; document?: EmployeeDocument; onClose: () => void }) {
  const { t } = useTranslation('hr')
  const save = useSaveEmployeeDocument(employeeId, document?.id)
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: { type: document?.type ?? '', number: document?.number ?? '', issued_on: document?.issued_on ?? '', expires_on: document?.expires_on ?? '', file: null },
  })
  const dialog = useFormSubmit(form, async (values) => {
    await save.mutateAsync(values)
    toast.success(t('document.saved'))
  }, onClose)
  return (
    <FormProvider {...form}>
      <FormDialog title={t(document ? 'document.editTitle' : 'document.new')} submit={t('document.save')} {...dialog} onClose={onClose}>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField name="type" label={t('fields.type')} options={EMPLOYEE_DOCUMENT_TYPES.map((value) => ({ value, label: t(`document.types.${value}`) }))} />
          <TextField name="number" label={t('fields.number')} script="code" />
          <TextField name="issued_on" label={t('fields.issued')} type="date" script="code" optional />
          <TextField name="expires_on" label={t('fields.expires')} type="date" script="code" />
        </div>
        <FileField name="file" label={t('fields.file')} optional />
        {document?.file && <p className="text-sm text-muted-foreground"><bdi>{document.file.file_name}</bdi> · {t('document.fileHint')}</p>}
      </FormDialog>
    </FormProvider>
  )
}
