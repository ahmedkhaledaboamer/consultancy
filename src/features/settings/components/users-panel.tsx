import { BanIcon, CircleCheckIcon, MailIcon, PencilIcon, PlusIcon, PowerIcon, PowerOffIcon, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { ActionDialog } from '@/components/common/action-dialog'
import { FilterBar, FilterSelect, MobileSort, SearchBox } from '@/components/common/filter-bar'
import { ServerTable } from '@/components/common/server-table'
import { StatusBadge, type Tone } from '@/components/common/status-badge'
import type { DataColumn } from '@/components/common/table-columns'
import { Button } from '@/components/ui/button'
import { useCan } from '@/features/auth/hooks'
import { ROLES } from '@/lib/permissions'
import { useFormat } from '@/lib/use-format'
import { useList } from '@/lib/use-list-state'
import { useSetUserActive, useUsers } from '../hooks'
import { USER_STATUSES, type UserAccount, type UserStatus } from '../types'
import { UserDialog } from './user-dialog'

const FILTERS = ['search', 'role', 'status'] as const
const LOOK: Record<UserStatus, { tone: Tone; icon: LucideIcon }> = {
  active: { tone: 'success', icon: CircleCheckIcon },
  invited: { tone: 'warning', icon: MailIcon },
  disabled: { tone: 'neutral', icon: BanIcon },
}

export function UsersPanel() {
  const { t } = useTranslation(['settings', 'common'])
  const format = useFormat()
  const can = useCan()
  const { filters, sort = 'role', page, filtered, set, reset } = useList(FILTERS)
  const [editing, setEditing] = useState<UserAccount | 'new'>()
  const [switching, setSwitching] = useState<UserAccount>()
  const query = useUsers({ ...filters, sort, page })
  const columns: DataColumn<UserAccount>[] = [
    {
      id: 'name', meta: { label: t('users.name') }, enableSorting: true,
      cell: ({ row: { original } }) => (
        <span className="grid whitespace-normal">
          <span className="font-medium">{format.text(original.name)}{original.is_self && <span className="font-normal text-muted-foreground"> ({t('users.you')})</span>}</span>
          <span className="text-muted-foreground">{format.text(original.client?.name ?? original.title)}</span>
        </span>
      ),
    },
    { id: 'email', meta: { label: t('users.email') }, enableSorting: true, cell: ({ row }) => <bdi dir="ltr" className="break-all">{row.original.email}</bdi> },
    { id: 'role', meta: { label: t('users.role') }, enableSorting: true, cell: ({ row }) => t(`common:roles.${row.original.role}`) },
    { id: 'status', meta: { label: t('users.status') }, enableSorting: true, cell: ({ row }) => <StatusBadge {...LOOK[row.original.status]}>{t(`users.${row.original.status}`)}</StatusBadge> },
    ...(can('settings.manage') ? [{
      id: 'actions', meta: { label: '' }, enableSorting: false,
      cell: ({ row: { original } }) => {
        const name = format.text(original.name)
        return (
          <span className="grid justify-items-start gap-1">
            <span className="inline-flex gap-1">
              {original.can.edit && <Button variant="ghost" size="icon-sm" aria-label={t('users.edit', { name })} onClick={() => setEditing(original)}><PencilIcon /></Button>}
              {original.can.deactivate && <Button variant="ghost" size="icon-sm" aria-label={t('users.deactivateOf', { name })} onClick={() => setSwitching(original)}><PowerOffIcon /></Button>}
              {original.can.activate && <Button variant="ghost" size="icon-sm" aria-label={t('users.activateOf', { name })} onClick={() => setSwitching(original)}><PowerIcon /></Button>}
            </span>
            {original.can.blocked && <span className="max-w-60 text-xs whitespace-normal text-muted-foreground">{format.text(original.can.blocked)}</span>}
          </span>
        )
      },
    }] satisfies DataColumn<UserAccount>[] : []),
  ]
  return (
    <section aria-label={t('tabs.users')} className="min-w-0 rounded-lg border bg-card">
      <FilterBar filtered={filtered} onReset={reset}>
        <SearchBox label={t('users.search')} value={filters.search} onChange={(search) => set({ search })} />
        <FilterSelect label={t('users.role')} all={t('users.allRoles')} value={filters.role} options={ROLES.map((value) => ({ value, label: t(`common:roles.${value}`) }))} onChange={(role) => set({ role })} />
        <FilterSelect label={t('users.status')} all={t('users.allStatuses')} value={filters.status} options={USER_STATUSES.map((value) => ({ value, label: t(`users.${value}`) }))} onChange={(status) => set({ status })} />
        <MobileSort value={sort} options={columns.filter((column) => column.enableSorting).map((column) => ({ value: column.id, label: column.meta.label }))} onChange={(next) => set({ sort: next })} />
        {can('settings.manage') && <Button className="ms-auto" onClick={() => setEditing('new')}><PlusIcon />{t('users.invite')}</Button>}
      </FilterBar>
      <ServerTable label={t('tabs.users')} query={query} columns={columns} sort={sort} empty={t('users.empty')} onChange={set} />
      {editing && <UserDialog user={editing === 'new' ? undefined : editing} onClose={() => setEditing(undefined)} />}
      {switching && <SwitchDialog user={switching} onClose={() => setSwitching(undefined)} />}
    </section>
  )
}

function SwitchDialog({ user, onClose }: { user: UserAccount; onClose: () => void }) {
  const { t } = useTranslation('settings')
  const format = useFormat()
  const save = useSetUserActive()
  const off = user.status !== 'disabled'
  const kind = off ? 'deactivate' : 'activate'
  const busy = off && (user.open_work.matters > 0 || user.open_work.tasks > 0)
  return (
    <ActionDialog
      title={t(`users.${kind}Title`)}
      description={t(`users.${kind}Text`)}
      confirm={t(`users.${kind}`)}
      destructive={off}
      facts={[
        { label: t('users.name'), value: format.text(user.name) },
        ...(busy ? [{ label: t('users.openMatters'), value: format.number(user.open_work.matters) }, { label: t('users.openTasks'), value: format.number(user.open_work.tasks) }] : []),
      ]}
      onConfirm={async () => {
        await save.mutateAsync({ id: user.id, active: !off })
        toast.success(t(off ? 'users.deactivated' : 'users.activated'))
      }}
      onClose={onClose}
    >
      {busy && <p className="text-start text-sm text-muted-foreground">{t('users.handOver')}</p>}
    </ActionDialog>
  )
}
