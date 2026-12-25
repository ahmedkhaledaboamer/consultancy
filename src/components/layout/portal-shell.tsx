import { Suspense } from 'react'
import { Outlet } from 'react-router'
import { PageLoader } from '@/components/common/states'
import { useUser } from '@/features/auth/hooks'
import { NotificationsMenu } from '@/features/notifications/notifications-menu'
import { FirmMark } from './firm-mark'
import { LanguageSwitch } from './language-switch'
import { PortalNav } from './portal-nav'
import { RoleSwitcher } from './role-switcher'
import { SkipLink } from './skip-link'
import { ThemeMenu } from './theme-menu'
import { UserMenu } from './user-menu'

/** Simple layout for clients, separate from the staff application. */
export function PortalShell() {
  const user = useUser()
  return (
    <div className="flex min-h-svh flex-col">
      <SkipLink />
      <header className="border-b bg-card">
        <div className="mx-auto flex min-h-16 max-w-5xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2">
          <FirmMark />
          <div className="ms-auto flex items-center gap-1">
            <RoleSwitcher />
            <NotificationsMenu key={`notifications-${user.id}`} />
            <LanguageSwitch />
            <ThemeMenu />
            <UserMenu />
          </div>
        </div>
        <PortalNav />
      </header>
      <main id="content" tabIndex={-1} className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 outline-none">
        <Suspense fallback={<PageLoader />}><Outlet /></Suspense>
      </main>
    </div>
  )
}
