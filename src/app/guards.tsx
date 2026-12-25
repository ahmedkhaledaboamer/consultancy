import { useQueryClient } from '@tanstack/react-query'
import { Suspense, type ReactNode } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router'
import { ErrorState, ForbiddenState, PageLoader } from '@/components/common/states'
import { useCan, useSession } from '@/features/auth/hooks'
import type { ReturnPath } from '@/features/auth/types'
import type { Permission } from '@/lib/permissions'
import { endedSessionKey } from '@/lib/query-client'

export function RequireAuth() {
  const session = useSession()
  const location = useLocation()
  const client = useQueryClient()
  if (session.isPending) return <PageLoader />
  if (session.isError) {
    return <ErrorState className="min-h-svh" error={session.error} onRetry={() => void session.refetch()} />
  }
  if (!session.data) {
    const state: ReturnPath = { from: location.pathname + location.search, userId: client.getQueryData<string>(endedSessionKey) }
    return <Navigate to="/login" replace state={state} />
  }
  return (
    <Suspense fallback={<PageLoader />}>
      <Outlet />
    </Suspense>
  )
}

export function RequirePermission({ permission, children }: { permission: Permission; children: ReactNode }) {
  const can = useCan()
  return can(permission) ? children : <ForbiddenState heading="h1" className="min-h-[60svh]" />
}

/** Clients land in the portal, staff on the dashboard. */
export function HomeRedirect() {
  const can = useCan()
  return <Navigate to={can('portal.view') ? '/portal' : '/dashboard'} replace />
}
