import { Suspense } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, Outlet, useLocation } from 'react-router'
import { FirmMark } from '@/components/layout/firm-mark'
import { LanguageSwitch } from '@/components/layout/language-switch'
import { ThemeMenu } from '@/components/layout/theme-menu'
import { ErrorState, PageLoader } from '@/components/common/states'
import { useSession } from '../hooks'
import type { ReturnPath } from '../types'

export function AuthLayout() {
  const { t } = useTranslation(['auth', 'common'])
  const session = useSession()
  const location = useLocation()

  if (session.isPending) return <PageLoader />
  if (session.isError) {
    return <ErrorState className="min-h-svh" error={session.error} onRetry={() => void session.refetch()} />
  }
  if (session.data) {
    const { from, userId } = (location.state ?? {}) as ReturnPath
    return <Navigate to={from && (!userId || userId === session.data.id) ? from : '/'} replace />
  }

  return (
    <div className="grid min-h-svh lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div className="hidden flex-col justify-between bg-sidebar p-10 text-sidebar-foreground lg:flex">
        <FirmMark />
        <div className="grid gap-8">
          <img src="/emblem.png" alt="" width={744} height={388} className="h-auto w-full max-w-sm" />
          <p className="max-w-sm text-2xl leading-relaxed font-medium text-balance">{t('common:firm.tagline')}</p>
        </div>
        <span aria-hidden className="h-1 w-16 rounded-full bg-sidebar-primary" />
      </div>
      <div className="flex flex-col">
        <header className="flex items-center justify-between gap-2 p-4 lg:justify-end">
          <FirmMark className="lg:hidden" />
          <div className="flex items-center gap-1">
            <LanguageSwitch />
            <ThemeMenu />
          </div>
        </header>
        <main className="flex flex-1 items-center justify-center p-4 pb-16">
          <div className="w-full max-w-sm">
            <Suspense fallback={<PageLoader className="min-h-64" />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  )
}
