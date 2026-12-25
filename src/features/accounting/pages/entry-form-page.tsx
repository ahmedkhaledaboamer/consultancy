import { zodResolver } from '@hookform/resolvers/zod'
import { CircleCheckIcon, PlusIcon, TriangleAlertIcon, XIcon } from 'lucide-react'
import { FormProvider, useFieldArray, useForm, useFormContext, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Navigate, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'
import { FieldGroup, MoneyField, SelectField, TextField } from '@/components/common/fields'
import { FormPage } from '@/components/common/form-page'
import { Money } from '@/components/common/money'
import { PageHeader } from '@/components/common/page-header'
import { QueryView } from '@/components/common/states'
import { useUnsavedChanges } from '@/components/common/use-unsaved-changes'
import { RowsSkeleton, Widget } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { dubaiToday } from '@/lib/today'
import { useDebounced } from '@/lib/use-debounced'
import { useFieldError } from '@/lib/use-form-errors'
import { useFormat } from '@/lib/use-format'
import { useSubmit } from '@/lib/use-submit'
import { optionalMoney, requiredDate, requiredText, text } from '@/lib/validation'
import { useEntry, useEntryPreview, useSaveEntry } from '../hooks'
import type { EntryInput, JournalEntry } from '../types'
import { useAccountOptions } from '../use-accounts'

const line = z.object({ account_id: requiredText, debit: optionalMoney, credit: optionalMoney, note: text })
const schema = z.object({ date: requiredDate, description: requiredText, reference: text, lines: z.array(line) })
const EMPTY = { account_id: '', debit: '', credit: '', note: '' }

export const NewEntryPage = () => <EntryForm />

export function EditEntryPage() {
  const id = useParams().id!
  return (
    <QueryView page query={useEntry(id)} skeleton={<RowsSkeleton />}>
      {(entry) => (entry.can.edit ? <EntryForm entry={entry} /> : <Navigate to={`/accounting/entries/${id}`} replace />)}
    </QueryView>
  )
}

function EntryForm({ entry }: { entry?: JournalEntry }) {
  const { t } = useTranslation('accounting')
  const format = useFormat()
  const navigate = useNavigate()
  const save = useSaveEntry(entry?.id)
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      date: entry?.date ?? dubaiToday(),
      description: entry ? format.text(entry.description) : '',
      reference: entry?.reference ?? '',
      lines: entry
        ? entry.lines.map(({ account, debit, credit, note }) => ({ account_id: account.id, debit: debit ?? '', credit: credit ?? '', note: format.text(note) }))
        : [EMPTY, EMPTY],
    },
  })
  const { allowLeave, prompt } = useUnsavedChanges(form.formState.isDirty)
  const { error, submit, pending } = useSubmit(form, async (values) => {
    const saved = await save.mutateAsync(values)
    allowLeave()
    toast.success(t('journal.saved'))
    void navigate(`/accounting/entries/${saved.id}`)
  })
  return (
    <FormProvider {...form}>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
        <PageHeader title={t(entry ? 'journal.edit' : 'journal.new')} description={entry?.id} />
        <FormPage submit={t('journal.save')} cancelTo={entry ? `/accounting/entries/${entry.id}` : '/accounting?tab=journal'} pending={pending} error={error} onSubmit={submit}>
          <FieldGroup title={t('journal.details')}>
            <TextField name="description" label={t('fields.description')} className="sm:col-span-2" />
            <TextField name="date" label={t('fields.date')} type="date" script="code" />
            <TextField name="reference" label={t('fields.reference')} script="code" optional />
          </FieldGroup>
          <EntryLines />
        </FormPage>
        {prompt}
      </div>
    </FormProvider>
  )
}

function EntryLines() {
  const { t } = useTranslation('accounting')
  const { control, formState } = useFormContext<EntryInput>()
  const fieldError = useFieldError()
  const accounts = useAccountOptions('entry')
  const { fields, append, remove } = useFieldArray({ control, name: 'lines' })
  // Too few lines, or an entry that does not balance: about the lines together, not one field.
  const { message, type = 'server' } = formState.errors.lines ?? {}
  const error = fieldError({ type, message })
  return (
    <Widget title={t('journal.linesTitle')} action={<Button type="button" variant="outline" onClick={() => append(EMPTY)}><PlusIcon />{t('journal.addLine')}</Button>}>
      {error && <p role="alert" className="px-4 pb-3 text-sm text-destructive">{error}</p>}
      <ol className="divide-y border-t">
        {fields.map((field, index) => (
          <li key={field.id}>
            <fieldset className="grid grid-cols-2 items-start gap-3 p-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.5fr)_auto]">
              <legend className="sr-only">{t('journal.line', { number: index + 1 })}</legend>
              <SelectField name={`lines.${index}.account_id`} label={t('fields.account')} options={accounts} className="col-span-2 lg:col-span-1" />
              <MoneyField name={`lines.${index}.debit`} label={t('fields.debit')} />
              <MoneyField name={`lines.${index}.credit`} label={t('fields.credit')} />
              <TextField name={`lines.${index}.note`} label={t('fields.note')} className="max-lg:col-span-2" />
              {/* An entry has two sides, so the last two lines stay. */}
              {fields.length > 2 && (
                <Button type="button" variant="ghost" size="icon" className="justify-self-end lg:mt-5" aria-label={t('journal.removeLine', { number: index + 1 })} onClick={() => remove(index)}><XIcon /></Button>
              )}
            </fieldset>
          </li>
        ))}
      </ol>
      <EntryTotals />
    </Widget>
  )
}

function EntryTotals() {
  const { t } = useTranslation('accounting')
  const { control } = useFormContext<EntryInput>()
  const lines = useWatch({ control, name: 'lines' })
  const settled = JSON.parse(useDebounced(JSON.stringify(lines), 300)) as EntryInput['lines']
  const { data } = useEntryPreview(settled)
  const started = data && (data.total_debit !== '0.00' || data.total_credit !== '0.00')
  return (
    <div role="status" className="border-t bg-muted/50 px-4 py-3 text-sm">
      {started ? (
        <div className="grid gap-2">
          <dl className="flex flex-wrap gap-x-8 gap-y-1 font-medium">
            <div className="flex gap-2"><dt className="text-muted-foreground">{t('journal.totalDebit')}</dt><dd><Money value={data.total_debit} /></dd></div>
            <div className="flex gap-2"><dt className="text-muted-foreground">{t('journal.totalCredit')}</dt><dd><Money value={data.total_credit} /></dd></div>
            {!data.balanced && <div className="flex gap-2"><dt className="text-muted-foreground">{t('journal.difference')}</dt><dd><Money value={data.difference} /></dd></div>}
          </dl>
          {data.balanced
            ? <p className="flex items-center gap-1.5 text-success"><CircleCheckIcon aria-hidden className="size-4" />{t('journal.balanced')}</p>
            : <p className="flex items-start gap-1.5 text-warning"><TriangleAlertIcon aria-hidden className="mt-0.5 size-4 shrink-0" />{t('journal.unbalanced')}</p>}
        </div>
      ) : <p className="text-muted-foreground">{t('journal.pendingTotals')}</p>}
    </div>
  )
}
