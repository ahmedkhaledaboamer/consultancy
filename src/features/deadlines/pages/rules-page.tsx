import { ArchiveIcon, CalendarClockIcon, CircleCheckIcon, PencilIcon, PlusIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { DataTable } from '@/components/common/data-table'
import { Notice } from '@/components/common/notice'
import { PageHeader } from '@/components/common/page-header'
import { EmptyState, QueryView } from '@/components/common/states'
import { StatusBadge } from '@/components/common/status-badge'
import type { DataColumn } from '@/components/common/table-columns'
import { RowsSkeleton } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { useCourtOptions } from '@/features/cases/hooks'
import { useDateText } from '@/lib/use-date-text'
import { useFormat } from '@/lib/use-format'
import { RuleDialog } from '../components/rule-dialog'
import { useDeadlineRules } from '../hooks'
import type { DeadlineRule } from '../types'

const STATES = {
  current: { tone: 'success', icon: CircleCheckIcon },
  future: { tone: 'warning', icon: CalendarClockIcon },
  ended: { tone: 'neutral', icon: ArchiveIcon },
} as const

export function DeadlineRulesPage() {
  const { t } = useTranslation(['deadlines', 'common'])
  const format = useFormat()
  const text = useDateText()
  const options = useCourtOptions().data
  // "new", or the rule to edit.
  const [open, setOpen] = useState<DeadlineRule | 'new'>()
  const columns: DataColumn<DeadlineRule>[] = [
    {
      id: 'title',
      meta: { label: t('rules.rule') },
      cell: ({ row }) => <span className="font-medium whitespace-normal">{format.text(row.original.title)}</span>,
    },
    { id: 'event', meta: { label: t('rules.event') }, cell: ({ row }) => format.text(row.original.event.name) },
    { id: 'days', meta: { label: t('rules.days'), align: 'end' }, cell: ({ row }) => format.number(row.original.days) },
    { id: 'court_type', meta: { label: t('rules.courtType') }, cell: ({ row }) => format.text(row.original.court_type.name) },
    { id: 'reference', meta: { label: t('rules.reference') }, cell: ({ row }) => format.text(row.original.legal_reference) },
    {
      id: 'effective',
      meta: { label: t('rules.effective') },
      cell: ({ row: { original: { effective_from, effective_to } } }) => (
        <span className="whitespace-normal">
          {effective_to
            ? t('rules.range', { from: text.date(effective_from), to: text.date(effective_to) })
            : t('rules.openEnded', { from: text.date(effective_from) })}
        </span>
      ),
    },
    {
      id: 'state',
      meta: { label: t('rules.state') },
      cell: ({ row }) => <StatusBadge {...STATES[row.original.state]}>{t(`rules.states.${row.original.state}`)}</StatusBadge>,
    },
    {
      id: 'actions',
      meta: { label: t('rules.actions'), align: 'end' },
      cell: ({ row }) => (
        <Button
          variant="ghost"
          size="sm"
          disabled={!options}
          aria-label={t('rules.edit', { title: `${format.text(row.original.title)} (${format.text(row.original.court_type.name)})` })}
          onClick={() => setOpen(row.original)}
        >
          <PencilIcon />
          {t('common:actions.edit')}
        </Button>
      ),
    },
  ]
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <PageHeader
        title={t('rules.title')}
        description={t('rules.description')}
        actions={
          <Button disabled={!options} onClick={() => setOpen('new')}>
            <PlusIcon />
            {t('rules.new')}
          </Button>
        }
      />
      <Notice tone="warning" title={t('demo')} />
      <section aria-label={t('rules.title')} className="min-w-0 rounded-lg border bg-card">
        <QueryView
          query={useDeadlineRules()}
          skeleton={<div className="pt-4"><RowsSkeleton /></div>}
          isEmpty={(rows) => rows.length === 0}
          empty={<EmptyState title={t('rules.empty')} className="py-16" />}
        >
          {(rows) => <DataTable label={t('rules.title')} columns={columns} rows={rows} sort="" />}
        </QueryView>
      </section>
      {open && options && <RuleDialog rule={open === 'new' ? undefined : open} options={options} onClose={() => setOpen(undefined)} />}
    </div>
  )
}
