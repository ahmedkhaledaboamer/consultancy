import { LockIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Note } from '@/components/common/note'
import { Spinner } from '@/components/common/spinner'
import { QueryView } from '@/components/common/states'
import { RowsSkeleton } from '@/components/common/widget'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { NativeSelect } from '@/components/ui/native-select'
import { ApiError } from '@/lib/api-client'
import { ROLES, type Permission, type Role } from '@/lib/permissions'
import { useApiErrorMessage } from '@/lib/use-form-errors'
import { useFormat } from '@/lib/use-format'
import { useMediaQuery } from '@/lib/use-media-query'
import { useRoles, useUpdateRole } from '../hooks'
import type { PermissionCell, PermissionMatrix } from '../types'

export function RolesPanel() {
  const { t } = useTranslation('settings')
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <Note>{t('roles.note')}</Note>
      <QueryView query={useRoles()} skeleton={<RowsSkeleton />}>{(matrix) => <Matrix matrix={matrix} />}</QueryView>
    </div>
  )
}

type Draft = Record<string, boolean>
const cellKey = (role: Role, permission: Permission) => `${role}:${permission}`

function Matrix({ matrix }: { matrix: PermissionMatrix }) {
  const { t } = useTranslation(['settings', 'common'])
  const format = useFormat()
  const errorMessage = useApiErrorMessage()
  const wide = useMediaQuery('(min-width: 1024px)')
  const [picked, setPicked] = useState<Role | 'all'>()
  const [draft, setDraft] = useState<Draft>({})
  const [error, setError] = useState<string>()
  const save = useUpdateRole()
  const shown = picked ?? (wide ? 'all' : 'partner')
  const roles = shown === 'all' ? ROLES : [shown]
  const rows = matrix.groups.flatMap((group) => group.permissions)
  const isOn = (permission: Permission, cell: PermissionCell) => draft[cellKey(cell.role, permission)] ?? cell.granted
  const changed = ROLES.filter((role) => rows.some(({ key, cells }) => cells.some((cell) => cell.role === role && isOn(key, cell) !== cell.granted)))
  const names = (list: readonly Role[]) => list.map((role) => t(`common:roles.${role}`)).join(format.isRtl ? '، ' : ', ')
  const reasons = [...new Set(rows.flatMap(({ cells }) => cells.flatMap((cell) => (cell.locked && roles.includes(cell.role) ? [format.text(cell.locked)] : []))))]

  const store = async () => {
    setError(undefined)
    try {
      for (const role of changed) {
        const permissions = rows.filter(({ key, cells }) => cells.some((cell) => cell.role === role && isOn(key, cell))).map(({ key }) => key)
        await save.mutateAsync({ role, permissions })
        // What is saved is no longer a draft, even when the next role is refused.
        setDraft((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !key.startsWith(`${role}:`))))
      }
      toast.success(t('roles.saved'))
    } catch (failure) {
      setError(failure instanceof ApiError && failure.status === 422 ? (failure.errors.permissions?.[0] ?? errorMessage(failure)) : errorMessage(failure))
    }
  }

  return (
    <>
      <section aria-label={t('tabs.roles')} className="min-w-0 rounded-lg border bg-card">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b p-3 text-sm">
          <NativeSelect aria-label={t('roles.show')} value={shown} onChange={(event) => setPicked(event.target.value as Role | 'all')}>
            <option value="all">{t('roles.all')}</option>
            {ROLES.map((role) => <option key={role} value={role}>{t(`common:roles.${role}`)}</option>)}
          </NativeSelect>
          {matrix.changed_roles.length > 0 && <p className="text-muted-foreground">{t('roles.custom', { roles: names(matrix.changed_roles) })}</p>}
          {!matrix.can_edit && <p className="text-muted-foreground">{t('roles.readOnly')}</p>}
        </div>
        {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- the table scrolls sideways, so the keyboard must reach it. */}
        <div role="region" aria-label={t('tabs.roles')} tabIndex={0} className="overflow-x-auto outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-muted-foreground">
                <th scope="col" className="px-4 py-2.5 text-start font-medium">{t('roles.permission')}</th>
                {roles.map((role) => <th key={role} scope="col" className="px-3 py-2.5 text-center font-medium">{t(`common:roles.${role}`)}</th>)}
              </tr>
            </thead>
            {matrix.groups.map((group) => (
              <tbody key={group.key} className="divide-y border-b">
                <tr className="bg-muted/60"><th scope="rowgroup" colSpan={roles.length + 1} className="px-4 py-2 text-start font-semibold">{t(`roles.group.${group.key}` as 'roles.group.clients')}</th></tr>
                {group.permissions.map(({ key, cells }) => {
                  const label = t(`permission.${key}`)
                  return (
                    <tr key={key}>
                      <th scope="row" className="px-4 py-2 text-start font-normal">{label}</th>
                      {cells.filter((cell) => roles.includes(cell.role)).map((cell) => (
                        <td key={cell.role} className="px-3 py-2 text-center">
                          <span className="inline-flex items-center gap-1">
                            <Checkbox
                              aria-label={`${t('roles.cell', { permission: label, role: t(`common:roles.${cell.role}`) })}${cell.locked ? ` (${t('roles.fixed')})` : ''}`}
                              checked={isOn(key, cell)}
                              disabled={cell.locked !== null || !matrix.can_edit || save.isPending}
                              onChange={(event) => {
                                const { checked } = event.target
                                setDraft((current) => ({ ...current, [cellKey(cell.role, key)]: checked }))
                              }}
                            />
                            {cell.locked && <LockIcon aria-hidden className="size-3 text-muted-foreground" />}
                          </span>
                        </td>
                      ))}
                    </tr>
                  )
                })}
              </tbody>
            ))}
          </table>
        </div>
        {reasons.length > 0 && (
          <div className="px-4 py-3 text-sm text-muted-foreground">
            <p className="flex items-center gap-1.5 font-medium"><LockIcon aria-hidden className="size-3.5" />{t('roles.why')}</p>
            <ul className="mt-1 list-disc ps-5">{reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
          </div>
        )}
      </section>
      {(changed.length > 0 || error) && (
        <div className="sticky bottom-3 z-10 grid gap-2 rounded-lg border bg-card p-3 shadow-md">
          {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p role="status" className="text-sm">{t('roles.changed', { roles: names(changed) })}</p>
            <div className="flex gap-2">
              <Button variant="outline" disabled={save.isPending} onClick={() => { setDraft({}); setError(undefined) }}>{t('roles.discard')}</Button>
              <Button disabled={save.isPending || changed.length === 0} onClick={() => void store()}>{save.isPending && <Spinner />}{t('roles.save')}</Button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
