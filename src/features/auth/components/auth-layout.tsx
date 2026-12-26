import { Suspense, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, Outlet, useLocation } from 'react-router'
import { LanguageSwitch } from '@/components/layout/language-switch'
import { ThemeMenu } from '@/components/layout/theme-menu'
import { ErrorState, PageLoader } from '@/components/common/states'
import { useSession } from '../hooks'
import type { ReturnPath } from '../types'

/**
 * A photo of a law library fills the screen, and the card stands in the middle of it. Wide screens show the gavel on one side of the
 * card and Lady Justice on the other. Upright screens have no room at the sides, so there the space above the card shows the statue.
 * The photo is soft and lies under a navy layer, so that it only sets the mood and the card is what people look at.
 */
function LawLibrary({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  return (
    <div className="relative isolate flex min-h-svh flex-col bg-sidebar">
      <div aria-hidden className="fixed inset-x-0 top-0 -z-10 h-lvh overflow-hidden bg-sidebar">
        <picture>
          <source media="(orientation: portrait) and (min-width: 40rem)" srcSet="/login-law-tablet.webp" />
          <source media="(orientation: portrait)" srcSet="/login-law-phone.webp" />
          <img
            src="/login-law-1920.webp"
            srcSet="/login-law-1280.webp 1280w, /login-law-1920.webp 1920w, /login-law-2560.webp 2560w"
            sizes="100vw"
            alt=""
            fetchPriority="high"
            className="size-full scale-[1.02] animate-in object-cover blur-[max(1.5px,0.14vw)] saturate-50 duration-1000 ease-out fade-in zoom-in-105 portrait:object-top"
          />
        </picture>
        <div className="absolute inset-0 bg-radial-[75%_85%_at_50%_45%] from-[#1d3a6b]/60 via-[#101e3a]/65 via-55% to-[#0a1322]/85" />
      </div>

      {/* The picture is dark in both themes, so what stands directly on it uses the dark colours. */}
      <header className="dark z-10 flex justify-end p-4 text-foreground sm:absolute sm:inset-x-0 sm:top-0 sm:px-6">
        <div className="flex gap-0.5 rounded-xl border border-white/15 bg-[#0a1322]/45 p-0.5 backdrop-blur-md">
          <LanguageSwitch />
          <ThemeMenu />
        </div>
      </header>
      <main className="flex flex-1 items-center justify-center px-3 sm:px-4 sm:pt-6 portrait:pt-[clamp(0rem,100svh-34.5rem,6.75rem)] portrait:sm:pt-44">
        <div className="relative w-full max-w-[29rem] rounded-[1.75rem] border border-white/30 bg-white/20 p-2 shadow-[0_40px_100px_-20px_rgb(0_0_0/0.8)] backdrop-blur-xl sm:p-2.5 dark:border-white/15 dark:bg-white/8">
          <span aria-hidden className="absolute inset-x-16 -top-px h-px bg-linear-to-r from-transparent via-sidebar-primary to-transparent" />
          <div className="rounded-[1.25rem] bg-card px-5 pt-6 pb-7 shadow-sm sm:px-9 sm:pt-7 sm:pb-8 dark:bg-card/85">
            <div className="mb-5 grid justify-items-center gap-2.5 text-center">
              <img src="/emblem.webp" alt="" width={576} height={300} className="h-auto w-36 [@media(max-height:50rem)]:w-28" />
              <p className="leading-tight font-semibold">{t('firm.name')}</p>
              <span aria-hidden className="h-0.5 w-10 rounded-full bg-sidebar-primary" />
            </div>
            {children}
          </div>
        </div>
      </main>
      <footer className="dark flex items-center justify-center gap-4 bg-linear-to-t from-[#0a1322]/80 via-[#0a1322]/60 to-transparent px-4 pt-5 pb-4 text-center text-sm text-foreground sm:pt-6 sm:pb-5">
        <span aria-hidden className="hidden h-px w-10 bg-linear-to-r from-transparent to-sidebar-primary sm:block rtl:bg-linear-to-l" />
        <p>{t('firm.tagline')}</p>
        <span aria-hidden className="hidden h-px w-10 bg-linear-to-l from-transparent to-sidebar-primary sm:block rtl:bg-linear-to-r" />
      </footer>
    </div>
  )
}

export function AuthLayout() {
  const session = useSession()
  const location = useLocation()

  if (session.isPending) return <LawLibrary><PageLoader className="min-h-64" /></LawLibrary>
  if (session.isError) {
    return <LawLibrary><ErrorState className="min-h-64" error={session.error} onRetry={() => void session.refetch()} /></LawLibrary>
  }
  if (session.data) {
    const { from, userId } = (location.state ?? {}) as ReturnPath
    return <Navigate to={from && (!userId || userId === session.data.id) ? from : '/'} replace />
  }

  return (
    <LawLibrary>
      <Suspense fallback={<PageLoader className="min-h-64" />}>
        <Outlet />
      </Suspense>
    </LawLibrary>
  )
}
