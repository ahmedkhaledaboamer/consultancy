import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useSwitchRole, useUser } from '@/features/auth/hooks'
import { env } from '@/lib/env'
import { ROLES, type Role } from '@/lib/permissions'

/** Demo aid. It disappears when the real API handles signing in. */
export function RoleSwitcher() {
  const { t } = useTranslation()
  const user = useUser()
  const switchRole = useSwitchRole()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  if (!env.demoAccounts) return null

  const onChange = (role: Role) =>
    switchRole.mutate(role, {
      onSuccess: () => {
        // Staff pages and the client portal use different layouts.
        if (role === 'client' || pathname.startsWith('/portal')) void navigate('/')
      },
      onError: () => toast.error(t('states.errorTitle')),
    })

  return (
    <Select value={user.role} onValueChange={(value) => onChange(value as Role)} disabled={switchRole.isPending}>
      <SelectTrigger aria-label={t('roles.switcher')} title={t('roles.hint')} className="max-w-18 border-dashed sm:max-w-none">
        <span className="hidden text-muted-foreground xl:inline">{t('roles.switcher')}</span>
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper" align="end">
        {ROLES.map((role) => (
          <SelectItem key={role} value={role}>
            {t(`roles.${role}`)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
