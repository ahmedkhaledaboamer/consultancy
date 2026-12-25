import { PlusIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FilterBar, FilterSelect, MobileSort, SearchBox } from '@/components/common/filter-bar'
import { Money } from '@/components/common/money'
import { ServerTable } from '@/components/common/server-table'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useCan } from '@/features/auth/hooks'
import { useFormat } from '@/lib/use-format'
import { useList } from '@/lib/use-list-state'
import { useTimeEntries, useTimePeople } from '../hooks'
import { TIME_STATUSES, type TimeTotals } from '../types'
import { EntryForm } from './entry-form'
import { useEntryColumns } from './use-entry-columns'

const FILTERS = ['search', 'user', 'status', 'from', 'to'] as const

/** Every time entry the user may see, or those of one matter. */
export function EntriesPanel({ matterId }: { matterId?: string }) {
  const { t } = useTranslation('time')
  const format = useFormat()
  const can = useCan()
  const { filters, sort = '-date', page, filtered, set, reset } = useList(FILTERS, matterId !== undefined)
  const people = useTimePeople(can('time.view_all'))
  const [adding, setAdding] = useState(false)
  const query = useTimeEntries({ ...filters, matter: matterId, sort, page })
  const columns = useEntryColumns(matterId === undefined)
  return (
    <section aria-label={t('tabs.entries')} className="min-w-0 rounded-lg border bg-card">
      <FilterBar filtered={filtered} onReset={reset}>
        <SearchBox label={t('list.search')} value={filters.search} onChange={(search) => set({ search })} />
        {can('time.view_all') && (
          <FilterSelect
            label={t('fields.person')}
            all={t('list.allPeople')}
            value={filters.user}
            options={(people.data ?? []).map(({ id, name }) => ({ value: id, label: format.text(name) }))}
            onChange={(user) => set({ user })}
          />
        )}
        <FilterSelect
          label={t('fields.status')}
          all={t('list.allStatuses')}
          value={filters.status}
          options={[...TIME_STATUSES.map((value) => ({ value, label: t(`status.${value}`) })), { value: 'unbilled', label: t('list.unbilled') }]}
          onChange={(status) => set({ status })}
        />
        {(['from', 'to'] as const).map((key) => (
          <label key={key} className="flex items-center gap-1.5 text-sm text-muted-foreground">
            {t(`list.${key}`)}
            <Input type="date" dir="ltr" value={filters[key]} onChange={(event) => set({ [key]: event.target.value })} className="w-36" />
          </label>
        ))}
        <MobileSort
          value={sort}
          options={columns.filter((column) => column.enableSorting).map((column) => ({ value: column.id, label: column.meta.label }))}
          onChange={(next) => set({ sort: next })}
        />
        {can('time.record') && <Button className="ms-auto" onClick={() => setAdding(true)}><PlusIcon />{t('entry.add')}</Button>}
      </FilterBar>
      {query.data && query.data.data.length > 0 && <Totals totals={query.data.meta.totals} />}
      <ServerTable label={t('tabs.entries')} query={query} columns={columns} sort={sort} empty={t('list.empty')} onChange={set} />
      {adding && <EntryForm initial={{ matter_id: matterId }} onClose={() => setAdding(false)} />}
    </section>
  )
}

function Totals({ totals }: { totals: TimeTotals }) {
  const { t } = useTranslation('time')
  const format = useFormat()
  return (
    <dl aria-label={t('list.totals')} className="grid grid-cols-2 gap-x-6 gap-y-2 border-b bg-muted/40 px-4 py-3 text-sm sm:flex sm:flex-wrap">
      {[
        { label: t('list.hours'), value: format.number(totals.hours) },
        { label: t('list.billableHours'), value: format.number(totals.billable_hours) },
        { label: t('list.value'), value: <Money value={totals.amount} /> },
        { label: t('list.unbilledValue'), value: <Money value={totals.unbilled_amount} /> },
      ].map(({ label, value }) => (
        <div key={label} className="sm:flex sm:gap-1.5">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="font-medium tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  )
}
