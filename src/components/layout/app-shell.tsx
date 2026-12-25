import { MenuIcon } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet } from 'react-router'
import { PageLoader } from '@/components/common/states'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { useCan, useUser } from '@/features/auth/hooks'
import { NotificationsMenu } from '@/features/notifications/notifications-menu'
import { GlobalSearch } from '@/features/search/global-search'
import { storage } from '@/lib/storage'
import { useFormat } from '@/lib/use-format'
import { LanguageSwitch } from './language-switch'
import { RoleSwitcher } from './role-switcher'
import { Sidebar, SidebarContent } from './sidebar'
import { SkipLink } from './skip-link'
import { ThemeMenu } from './theme-menu'
import { useSectionTitle } from './use-section-title'
import { UserMenu } from './user-menu'

// Brings the form libraries with it. Until it is there, the header simply has no timer, as while it asks the API.
const TimerMenu = lazy(() => import('@/features/time/components/timer-menu').then((module) => ({ default: module.TimerMenu })))

const COLLAPSED_KEY = 'erp.sidebar.collapsed'

export function AppShell() {
  const { t } = useTranslation()
  const { isRtl } = useFormat()
  const user = useUser()
  const can = useCan()
  useSectionTitle()
  const [collapsed, setCollapsed] = useState(() => storage.get(COLLAPSED_KEY) === 'true')
  const [menuOpen, setMenuOpen] = useState(false)

  const toggle = () => {
    setCollapsed(!collapsed)
    storage.set(COLLAPSED_KEY, String(!collapsed))
  }

  return (
    <div className="flex min-h-svh">
      <SkipLink />
      <Sidebar collapsed={collapsed} onToggle={toggle} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-1 border-b bg-card px-2 sm:gap-2 sm:px-4 lg:px-6">
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon-lg" className="lg:hidden" aria-label={t('nav.open')}>
                <MenuIcon />
              </Button>
            </SheetTrigger>
            <SheetContent
              side={isRtl ? 'right' : 'left'}
              showCloseButton={false}
              className="gap-0 bg-sidebar text-sidebar-foreground"
            >
              <SheetTitle className="sr-only">{t('nav.main')}</SheetTitle>
              <SheetDescription className="sr-only">{t('firm.name')}</SheetDescription>
              <SidebarContent onNavigate={() => setMenuOpen(false)} />
            </SheetContent>
          </Sheet>
          <GlobalSearch key={`search-${user.id}`} />
          <div className="ms-auto flex items-center gap-0.5 sm:gap-1">
            {can('time.record') && <Suspense><TimerMenu key={`timer-${user.id}`} /></Suspense>}
            <RoleSwitcher />
            <LanguageSwitch />
            <ThemeMenu />
            <NotificationsMenu key={`notifications-${user.id}`} />
            <UserMenu />
          </div>
        </header>
        <main id="content" tabIndex={-1} className="flex-1 p-4 outline-none lg:p-6">
          <div className="mx-auto max-w-screen-2xl">
            {/* The key remounts the page when the demo role changes, so no data carries over. */}
            <Suspense key={user.id} fallback={<PageLoader className="min-h-64" />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  )
}
