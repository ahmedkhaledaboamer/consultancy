import { LogOutIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useLogout, useUser } from '@/features/auth/hooks'
import { useFormat } from '@/lib/use-format'

export function UserMenu() {
  const { t } = useTranslation()
  const format = useFormat()
  const user = useUser()
  const logout = useLogout()
  const name = format.text(user.name)
  // Arabic letters join, so Arabic initials are separated by a space.
  const initials = name.split(' ').filter((_, i, all) => i === 0 || i === all.length - 1)
    .map((word) => word.replace(/^ال(?=..)/, '').charAt(0)).join(format.isRtl ? ' ' : '')

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-lg" className="rounded-full" aria-label={t('header.account', { name })}>
          <Avatar className="size-8">
            <AvatarFallback className="bg-primary text-xs font-medium text-primary-foreground">{initials}</AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="grid gap-0.5 font-normal">
          <span className="text-sm font-medium text-foreground">{name}</span>
          <span className="text-xs">{format.text(user.title)}</span>
          <bdi className="text-xs">{user.email}</bdi>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="py-1.5"
          disabled={logout.isPending}
          onSelect={() => logout.mutate(undefined, { onError: () => toast.error(t('states.errorDescription')) })}
        >
          <LogOutIcon aria-hidden className="rtl:-scale-x-100" />
          {t('actions.signOut')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
