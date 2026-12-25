import { CheckIcon, PlusIcon, RotateCcwIcon, XIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { ActionDialog } from '@/components/common/action-dialog'
import { FilterBar, FilterSelect, MobileSort, SearchBox } from '@/components/common/filter-bar'
import { MatterLink, MatterName } from '@/components/common/matter-link'
import { Money, Ref } from '@/components/common/money'
import { ReasonDialog } from '@/components/common/reason-dialog'
import { ServerTable } from '@/components/common/server-table'
import type { DataColumn } from '@/components/common/table-columns'
import { Button } from '@/components/ui/button'
import { useCan } from '@/features/auth/hooks'
import { useFormat } from '@/lib/use-format'
import { useList } from '@/lib/use-list-state'
import { useApproveMovement, useMovements, useRejectMovement, useReverseMovement } from '../hooks'
import { MOVEMENT_STATUSES, MOVEMENT_TYPES, type FundMovement } from '../types'
import { FundsBox, MovementReason, MovementStatusBadge, MovementType, SignedAmount } from './funds-parts'
import { MovementForm } from './movement-form'

const FILTERS = ['search', 'type', 'status'] as const

/** The ledger: of everybody, of one client, of one matter, or only what waits for approval. */
export function MovementsPanel({ clientId, matterId, approvals = false }: { clientId?: string; matterId?: string; approvals?: boolean }) {
  const { t } = useTranslation('funds')
  const can = useCan()
  const embedded = Boolean(clientId || matterId)
  const { filters, sort = '-date', page, filtered, set, reset } = useList(FILTERS, embedded)
  const query = useMovements({ ...filters, ...(approvals && { status: 'pending' }), client: clientId, matter: matterId, sort, page })
  const [adding, setAdding] = useState(false)
  const [action, setAction] = useState<{ kind: 'approve' | 'reject' | 'reverse'; movement: FundMovement }>()
  const columns = useMovementColumns({ withClient: !embedded, withMatter: !matterId, approvals, onAct: setAction })
  const label = t(approvals ? 'tabs.approvals' : 'tabs.movements')
  return (
    <FundsBox label={label}>
      {approvals ? (
        <p className="border-b p-3 text-sm text-muted-foreground">{t('approval.description')}</p>
      ) : (
        <FilterBar filtered={filtered} onReset={reset}>
          <SearchBox label={t('list.search')} value={filters.search} onChange={(search) => set({ search })} />
          <FilterSelect
            label={t('fields.type')}
            all={t('list.allTypes')}
            value={filters.type}
            options={MOVEMENT_TYPES.map((value) => ({ value, label: t(`type.${value}`) }))}
            onChange={(type) => set({ type })}
          />
          <FilterSelect
            label={t('fields.status')}
            all={t('list.allStatuses')}
            value={filters.status}
            options={MOVEMENT_STATUSES.map((value) => ({ value, label: t(`status.${value}`) }))}
            onChange={(status) => set({ status })}
          />
          <MobileSort
            value={sort}
            options={columns.filter((column) => column.enableSorting).map((column) => ({ value: column.id, label: column.meta.label }))}
            onChange={(next) => set({ sort: next })}
          />
          {can('client_funds.manage') && <Button className="ms-auto" onClick={() => setAdding(true)}><PlusIcon />{t('movement.new')}</Button>}
        </FilterBar>
      )}
      <ServerTable label={label} query={query} columns={columns} sort={sort} empty={t(approvals ? 'approval.empty' : 'list.empty')} onChange={set} />
      {adding && <MovementForm clientId={clientId} matterId={matterId} onClose={() => setAdding(false)} />}
      {action && <MovementAction {...action} onClose={() => setAction(undefined)} />}
    </FundsBox>
  )
}

function useMovementColumns({
  withClient, withMatter, approvals, onAct,
}: {
  withClient: boolean
  withMatter: boolean
  approvals: boolean
  onAct: (action: { kind: 'approve' | 'reject' | 'reverse'; movement: FundMovement }) => void
}): DataColumn<FundMovement>[] {
  const { t } = useTranslation('funds')
  const format = useFormat()
  const isolate = (number: string) => `\u2066${number}\u2069`
  return [
    {
      id: 'date', meta: { label: t('fields.date') }, enableSorting: true,
      cell: ({ row: { original } }) => <span className="grid"><span className="font-medium">{format.date(original.date)}</span><span className="text-muted-foreground"><Ref>{original.id}</Ref></span></span>,
    },
    ...(withClient || withMatter
      ? [{
          id: 'client', meta: { label: t(withClient ? 'fields.client' : 'fields.matter') }, enableSorting: withClient,
          cell: ({ row: { original } }) => (
            <span className="grid whitespace-normal">
              {withClient && <Link to={`/client-funds/${original.client.id}`} className="font-medium underline-offset-4 hover:underline">{format.text(original.client.name)}</Link>}
              {withMatter && <span className="text-muted-foreground"><MatterLink matter={original.matter} /></span>}
            </span>
          ),
        } satisfies DataColumn<FundMovement>]
      : []),
    { id: 'type', meta: { label: t('fields.type') }, enableSorting: false, cell: ({ row }) => <MovementType movement={row.original} /> },
    {
      id: 'reason', meta: { label: t('fields.reason') }, enableSorting: false,
      cell: ({ row: { original } }) => (
        <span className="grid">
          <MovementReason movement={original} />
          {original.invoice_id && <span className="text-muted-foreground"><InvoiceLink id={original.invoice_id} /></span>}
          {approvals && <span className="whitespace-normal text-muted-foreground">{t('fields.requestedBy')}: {format.text(original.requested_by.name)}</span>}
        </span>
      ),
    },
    { id: 'amount', meta: { label: t('fields.amount'), align: 'end' }, enableSorting: true, cell: ({ row }) => <span className="font-medium"><SignedAmount movement={row.original} /></span> },
    ...(approvals ? [] : [
      { id: 'after', meta: { label: t('fields.after'), align: 'end' }, enableSorting: false, cell: ({ row }) => (row.original.balance_after ? <Money value={row.original.balance_after} /> : '—') },
    ] satisfies DataColumn<FundMovement>[]),
    {
      id: 'status', meta: { label: t('fields.status') }, enableSorting: !approvals,
      cell: ({ row: { original } }) => {
        const { can } = original
        return (
          <span className="grid justify-items-start gap-1.5 whitespace-normal max-md:justify-items-end">
            {!approvals && <MovementStatusBadge status={original.status} />}
            {can.approve && can.reject && (
              <span className="flex gap-1.5">
                <Button size="sm" aria-label={t('approval.approveOf', { number: original.id })} onClick={() => onAct({ kind: 'approve', movement: original })}><CheckIcon />{t('approval.approve')}</Button>
                <Button size="sm" variant="outline" aria-label={t('approval.rejectOf', { number: original.id })} onClick={() => onAct({ kind: 'reject', movement: original })}><XIcon />{t('approval.reject')}</Button>
              </span>
            )}
            {can.blocked && <span className="max-w-64 text-muted-foreground">{format.text(can.blocked)}</span>}
            {can.reverse && !approvals && (
              <Button size="xs" variant="ghost" aria-label={t('reverse.of', { number: isolate(original.id) })} onClick={() => onAct({ kind: 'reverse', movement: original })}><RotateCcwIcon />{t('reverse.action')}</Button>
            )}
          </span>
        )
      },
    },
  ]
}

function InvoiceLink({ id }: { id: string }) {
  const can = useCan()
  return can('billing.view') ? <Link to={`/billing/invoices/${id}`} className="text-primary underline-offset-4 hover:underline"><Ref>{id}</Ref></Link> : <Ref>{id}</Ref>
}

function MovementAction({ kind, movement, onClose }: { kind: 'approve' | 'reject' | 'reverse'; movement: FundMovement; onClose: () => void }) {
  const { t } = useTranslation('funds')
  const format = useFormat()
  const approve = useApproveMovement()
  const reject = useRejectMovement()
  const reverse = useReverseMovement()
  const client = format.text(movement.client.name)
  if (kind === 'approve') {
    return (
      <ActionDialog
        title={t('approval.approveTitle')}
        description={t('approval.approveDescription')}
        confirm={t('approval.approve')}
        facts={[
          { label: t('fields.type'), value: t(`type.${movement.type}`) },
          { label: t('fields.client'), value: client },
          { label: t('fields.matter'), value: <MatterName matter={movement.matter} /> },
          ...(movement.invoice_id ? [{ label: t('fields.invoice'), value: <Ref>{movement.invoice_id}</Ref> }] : []),
          { label: t('fields.amount'), value: <Money value={movement.amount} /> },
        ]}
        onConfirm={async () => {
          await approve.mutateAsync(movement.id)
          toast.success(t('approval.approved'))
        }}
        onClose={onClose}
      />
    )
  }
  const isReject = kind === 'reject'
  return (
    <ReasonDialog
      title={isReject ? t('approval.rejectTitle') : t('reverse.title', { number: `\u2066${movement.id}\u2069` })}
      description={isReject ? t('approval.rejectDescription') : t('reverse.description', { client, amount: `\u2066${format.money(movement.amount)}\u2069` })}
      submit={t(isReject ? 'approval.reject' : 'reverse.action')}
      destructive={isReject}
      onSubmit={async (reason) => {
        await (isReject ? reject : reverse).mutateAsync({ id: movement.id, reason })
        toast.success(t(isReject ? 'approval.rejected' : 'reverse.done'))
      }}
      onClose={onClose}
    />
  )
}
