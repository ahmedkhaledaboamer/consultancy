import { zodResolver } from '@hookform/resolvers/zod'
import { SearchIcon } from 'lucide-react'
import { useState } from 'react'
import { FormProvider, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { z } from 'zod'
import { DataTable, Pagination } from '@/components/common/data-table'
import { TextField } from '@/components/common/fields'
import { FilterBar, FilterSelect, SearchBox } from '@/components/common/filter-bar'
import { MatterLink } from '@/components/common/matter-link'
import { PageHeader } from '@/components/common/page-header'
import { Spinner } from '@/components/common/spinner'
import { EmptyState, QueryView } from '@/components/common/states'
import type { DataColumn } from '@/components/common/table-columns'
import { RowsSkeleton, Widget } from '@/components/common/widget'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { useCan } from '@/features/auth/hooks'
import { applyServerErrors } from '@/lib/form-errors'
import { useApiErrorMessage } from '@/lib/use-form-errors'
import { useFormat } from '@/lib/use-format'
import { useListParams } from '@/lib/use-list-params'
import { text } from '@/lib/validation'
import { CheckStatusBadge } from '../components/check-status-badge'
import { TermText } from '../components/check-view'
import { useConflictChecks, useRunCheck } from '../hooks'
import { CHECK_STATUSES, type ConflictCheckListItem } from '../types'

export function ConflictsPage() {
  const { t } = useTranslation('conflicts')
  const can = useCan()
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <PageHeader title={t('title')} description={t('description')} />
      {can('conflicts.run') && <SearchForm />}
      <History />
    </div>
  )
}

const schema = z.object({ name: text, identifier: text })

function SearchForm() {
  const { t } = useTranslation('conflicts')
  const navigate = useNavigate()
  const errorMessage = useApiErrorMessage()
  const run = useRunCheck()
  const [error, setError] = useState<string>()
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { name: '', identifier: '' } })
  const submit = form.handleSubmit(async (values) => {
    setError(undefined)
    try {
      const check = await run.mutateAsync(values)
      void navigate(`/conflicts/${check.id}`)
    } catch (failure) {
      if (!applyServerErrors(form, failure)) setError(errorMessage(failure))
    }
  })
  return (
    <Widget title={t('search.title')} description={t('search.description')}>
      <FormProvider {...form}>
        <form noValidate className="grid items-start gap-4 px-4 pb-4 md:grid-cols-[2fr_1fr_auto]" onSubmit={(event) => void submit(event)}>
          {error && (
            <Alert variant="destructive" className="md:col-span-3">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <TextField name="name" label={t('search.name')} hint={t('search.nameHint')} />
          <TextField name="identifier" label={t('search.identifier')} script="code" optional />
          <Button type="submit" className="md:mt-5" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? <Spinner /> : <SearchIcon />}
            {t('search.submit')}
          </Button>
        </form>
      </FormProvider>
    </Widget>
  )
}

function History() {
  const { t } = useTranslation(['conflicts', 'common'])
  const format = useFormat()
  const { filters, page, filtered, set, reset } = useListParams(['search', 'status'] as const)
  const query = useConflictChecks({ ...filters, page })
  const columns: DataColumn<ConflictCheckListItem>[] = [
    {
      id: 'terms',
      meta: { label: t('history.searched') },
      cell: ({ row: { original: check } }) => (
        <div className="min-w-56 whitespace-normal">
          <Link to={`/conflicts/${check.id}`} className="font-medium underline-offset-4 hover:underline">
            <TermText term={{ ...check.terms[0]!, identifier: check.terms[0]!.name.en ? '' : check.terms[0]!.identifier }} />
          </Link>
          <p className="text-muted-foreground">
            <bdi dir="ltr">{check.id}</bdi>
            {check.terms.length > 1 && ` · ${t('history.others', { count: check.terms.length - 1 })}`}
          </p>
        </div>
      ),
    },
    { id: 'status', meta: { label: t('history.decision') }, cell: ({ row }) => <CheckStatusBadge status={row.original.status} /> },
    {
      id: 'matches',
      meta: { label: t('history.matches'), align: 'end' },
      cell: ({ row }) => format.number(row.original.matches_count),
    },
    {
      id: 'matter',
      meta: { label: t('history.matter') },
      cell: ({ row }) => (
        <span className="whitespace-normal">
          {row.original.matter ? <MatterLink matter={row.original.matter} /> : <span className="text-muted-foreground">{t('history.enquiry')}</span>}
        </span>
      ),
    },
    { id: 'by', meta: { label: t('history.by') }, cell: ({ row }) => format.text(row.original.created_by.name) },
    { id: 'created_at', meta: { label: t('history.date') }, cell: ({ row }) => format.date(row.original.created_at) },
  ]
  return (
    <Widget title={t('history.title')} description={t('history.description')}>
      <div className="border-t">
        <FilterBar filtered={filtered} onReset={reset}>
          <SearchBox label={t('history.search')} value={filters.search} onChange={(search) => set({ search })} />
          <FilterSelect
            label={t('history.decision')}
            all={t('history.allDecisions')}
            value={filters.status}
            options={CHECK_STATUSES.map((value) => ({ value, label: t(`status.${value}`) }))}
            onChange={(status) => set({ status })}
          />
        </FilterBar>
        <QueryView
          query={query}
          skeleton={<div className="pt-4"><RowsSkeleton /></div>}
          isEmpty={(result) => result.data.length === 0}
          empty={<EmptyState title={filtered ? t('common:table.noMatches') : t('history.empty')} />}
        >
          {(result) => (
            <>
              <DataTable
                label={t('history.title')}
                columns={columns}
                rows={result.data}
                sort="-created_at"
                busy={query.isPlaceholderData}
              />
              <Pagination meta={result.meta} onPageChange={(next) => set({ page: String(next) })} />
            </>
          )}
        </QueryView>
      </div>
    </Widget>
  )
}
