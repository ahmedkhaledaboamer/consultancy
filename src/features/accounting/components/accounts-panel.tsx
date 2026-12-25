import { EllipsisVerticalIcon, PencilIcon, PlusIcon, PowerIcon, PowerOffIcon, Trash2Icon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { ActionDialog } from '@/components/common/action-dialog'
import { FilterBar, FilterSelect, SearchBox } from '@/components/common/filter-bar'
import { Money, Ref } from '@/components/common/money'
import { Note } from '@/components/common/note'
import { EmptyState, QueryView } from '@/components/common/states'
import { StatusBadge } from '@/components/common/status-badge'
import { RowsSkeleton } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useCan } from '@/features/auth/hooks'
import { useFormat } from '@/lib/use-format'
import { useList } from '@/lib/use-list-state'
import { cn } from '@/lib/utils'
import { useAccounts, useAccountStatus, useRemoveAccount } from '../hooks'
import { ACCOUNT_TYPES, type Account } from '../types'
import { AccountDialog } from './account-dialog'

const FILTERS = ['search', 'type'] as const
type Step = 'edit' | 'add' | 'deactivate' | 'activate' | 'remove'

/** The matching accounts with the headings above them, so the tree still makes sense. */
function matching(accounts: Account[], search: string, type: string): Account[] {
  const words = search.toLowerCase()
  const keep = new Set<string | null>()
  for (const account of accounts.toReversed()) {
    const hit = (!type || account.type === type) && [account.code, account.name.en, account.name.ar].join(' ').toLowerCase().includes(words)
    if (hit || keep.has(account.id)) keep.add(account.id).add(account.parent_id)
  }
  return accounts.filter((account) => keep.has(account.id))
}

export function AccountsPanel() {
  const { t } = useTranslation(['accounting', 'common'])
  const can = useCan()
  const { filters, filtered, set, reset } = useList(FILTERS)
  const [step, setStep] = useState<{ kind: Step; account?: Account }>()
  const query = useAccounts()
  const rows = matching(query.data ?? [], filters.search, filters.type)
  const close = () => setStep(undefined)
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <Note tone="funds">{t('accounts.clientNote')}</Note>
      <section aria-label={t('tabs.accounts')} className="min-w-0 rounded-lg border bg-card">
        <FilterBar filtered={filtered} onReset={reset}>
          <SearchBox label={t('accounts.search')} value={filters.search} onChange={(search) => set({ search })} />
          <FilterSelect
            label={t('fields.type')}
            all={t('accounts.allTypes')}
            value={filters.type}
            options={ACCOUNT_TYPES.map((value) => ({ value, label: t(`type.${value}`) }))}
            onChange={(type) => set({ type })}
          />
          {can('accounting.manage') && <Button className="ms-auto" onClick={() => setStep({ kind: 'add' })}><PlusIcon />{t('accounts.new')}</Button>}
        </FilterBar>
        <QueryView
          query={query}
          skeleton={<div className="pt-4"><RowsSkeleton /></div>}
          isEmpty={() => rows.length === 0}
          empty={<EmptyState title={t('accounts.none')} className="py-12" />}
        >
          {() => (
            <table className="w-full text-sm">
              <caption className="sr-only">{t('tabs.accounts')}</caption>
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th scope="col" className="px-4 py-2.5 text-start font-medium">{t('fields.account')}</th>
                  <th scope="col" className="px-2 py-2.5 text-end font-medium">{t('fields.balance')}</th>
                  <th scope="col" className="w-12"><span className="sr-only">{t('common:actions.more')}</span></th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((account) => <AccountRow key={account.id} account={account} onStep={(kind) => setStep({ kind, account })} />)}
              </tbody>
            </table>
          )}
        </QueryView>
      </section>
      {step?.kind === 'add' && <AccountDialog parent={step.account} onClose={close} />}
      {step?.kind === 'edit' && <AccountDialog account={step.account} onClose={close} />}
      {step?.account && step.kind !== 'add' && step.kind !== 'edit' && <AccountAction kind={step.kind} account={step.account} onClose={close} />}
    </div>
  )
}

function AccountRow({ account, onStep }: { account: Account; onStep: (step: Step) => void }) {
  const { t } = useTranslation('accounting')
  const format = useFormat()
  const name = format.text(account.name)
  const { can } = account
  const mayAdd = can.edit && account.group && account.active && !account.client_money
  const actions = [
    can.edit && { kind: 'edit' as const, icon: PencilIcon, label: t('accounts.edit') },
    mayAdd && { kind: 'add' as const, icon: PlusIcon, label: t('accounts.newUnder') },
    can.deactivate && { kind: 'deactivate' as const, icon: PowerOffIcon, label: t('accounts.deactivate') },
    can.activate && { kind: 'activate' as const, icon: PowerIcon, label: t('accounts.activate') },
    can.remove && { kind: 'remove' as const, icon: Trash2Icon, label: t('accounts.remove') },
  ].filter((action) => action !== false)
  return (
    <tr className={cn(account.depth === 0 && 'bg-muted/60', account.group && 'font-semibold')}>
      <th scope="row" className="px-4 py-2 text-start font-[inherit]">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1" style={{ paddingInlineStart: `${account.depth * 1.125}rem` }}>
          <span className="text-muted-foreground tabular-nums"><Ref>{account.code}</Ref></span>
          {account.group
            ? name
            : <Link to={`/accounting/accounts/${account.id}`} className="text-primary underline-offset-4 hover:underline">{name}</Link>}
          {account.client_money && !account.group && <span className="rounded-md bg-brand-soft px-1.5 py-0.5 text-xs font-medium">{t('accounts.clientMoney')}</span>}
          {!account.active && <StatusBadge tone="neutral">{t('accounts.inactive')}</StatusBadge>}
        </span>
      </th>
      <td className="px-2 py-2 text-end"><Money value={account.balance} /></td>
      <td className="pe-2 text-end">
        {actions.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label={t('accounts.actionsOf', { name })}><EllipsisVerticalIcon /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              {actions.map(({ kind, icon: Icon, label }) => (
                <DropdownMenuItem key={kind} className="py-1.5" onSelect={() => onStep(kind)}><Icon aria-hidden />{label}</DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </td>
    </tr>
  )
}

function AccountAction({ kind, account, onClose }: { kind: 'deactivate' | 'activate' | 'remove'; account: Account; onClose: () => void }) {
  const { t } = useTranslation('accounting')
  const format = useFormat()
  const status = useAccountStatus()
  const remove = useRemoveAccount()
  const DONE = { deactivate: 'accounts.deactivated', activate: 'accounts.activated', remove: 'accounts.removed' } as const
  return (
    <ActionDialog
      title={t(`accounts.${kind}Title`)}
      description={t(`accounts.${kind}Text`)}
      confirm={t(`accounts.${kind}`)}
      destructive={kind !== 'activate'}
      facts={[{ label: t('fields.account'), value: <><Ref>{account.code}</Ref> {format.text(account.name)}</> }, { label: t('fields.balance'), value: <Money value={account.balance} /> }]}
      onConfirm={async () => {
        await (kind === 'remove' ? remove.mutateAsync(account.id) : status.mutateAsync({ id: account.id, active: kind === 'activate' }))
        toast.success(t(DONE[kind]))
      }}
      onClose={onClose}
    />
  )
}
