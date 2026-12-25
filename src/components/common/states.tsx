import type { UseQueryResult } from '@tanstack/react-query'
import { CloudAlertIcon, FileQuestionIcon, InboxIcon, LockIcon, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Spinner } from '@/components/common/spinner'
import { Button } from '@/components/ui/button'
import { ApiError, NETWORK_ERROR } from '@/lib/api-client'
import { cn } from '@/lib/utils'

export function StateMessage({
  icon: Icon,
  title,
  description,
  action,
  heading: Heading = 'p',
  role,
  className,
}: {
  icon: LucideIcon
  title: string
  description?: string
  action?: ReactNode
  heading?: 'h1' | 'p'
  role?: 'alert' | 'status'
  className?: string
}) {
  return (
    <div
      role={role}
      className={cn('flex flex-col items-center justify-center gap-1 px-4 py-8 text-center', className)}
    >
      <Icon aria-hidden className="mb-2 size-6 text-muted-foreground" />
      <Heading className="font-medium">{title}</Heading>
      {description && <p className="max-w-sm text-sm text-balance text-muted-foreground">{description}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  )
}

export function EmptyState({ title, className }: { title: string; className?: string }) {
  return <StateMessage icon={InboxIcon} title={title} className={className} />
}

export function ForbiddenState({ heading, className }: { heading?: 'h1' | 'p'; className?: string }) {
  const { t } = useTranslation()
  return (
    <StateMessage
      icon={LockIcon}
      heading={heading}
      title={t('states.forbiddenTitle')}
      description={t('states.forbiddenDescription')}
      className={className}
    />
  )
}

export function NotFoundState() {
  const { t } = useTranslation()
  return (
    <StateMessage
      heading="h1"
      icon={FileQuestionIcon}
      title={t('states.notFoundTitle')}
      description={t('states.notFoundDescription')}
      action={
        <Button asChild variant="outline">
          <Link to="/">{t('actions.goHome')}</Link>
        </Button>
      }
      className="min-h-[60svh]"
    />
  )
}

export function ErrorState({
  error,
  onRetry,
  className,
}: {
  error: unknown
  onRetry: () => void
  className?: string
}) {
  const { t } = useTranslation()
  const offline = error instanceof ApiError && error.status === NETWORK_ERROR
  return (
    <StateMessage
      role="alert"
      icon={CloudAlertIcon}
      title={t('states.errorTitle')}
      description={t(offline ? 'states.networkDescription' : 'states.errorDescription')}
      action={
        <Button variant="outline" onClick={onRetry}>
          {t('actions.retry')}
        </Button>
      }
      className={className}
    />
  )
}

export function PageLoader({ className }: { className?: string }) {
  const { t } = useTranslation()
  return (
    <div role="status" className={cn('flex min-h-svh items-center justify-center gap-2 text-muted-foreground', className)}>
      <Spinner />
      {t('states.loading')}
    </div>
  )
}

/** Renders the loading, error, no-permission and empty states of a query, then its data. */
export function QueryView<T>({
  query,
  skeleton,
  isEmpty,
  empty,
  page = false,
  children,
}: {
  query: UseQueryResult<T>
  skeleton: ReactNode
  isEmpty?: (data: T) => boolean
  empty?: ReactNode
  /** The query is the whole page, so its problems need a page heading. */
  page?: boolean
  children: (data: T) => ReactNode
}) {
  const { t } = useTranslation()
  if (query.isPending) {
    return (
      <div role="status">
        <span className="sr-only">{t('states.loading')}</span>
        {skeleton}
      </div>
    )
  }
  if (query.isError) {
    const status = query.error instanceof ApiError ? query.error.status : undefined
    if (page && status === 404) return <NotFoundState />
    if (status === 403) {
      return page ? <ForbiddenState heading="h1" className="min-h-[60svh]" /> : <ForbiddenState />
    }
    return <ErrorState error={query.error} onRetry={() => void query.refetch()} />
  }
  if (isEmpty?.(query.data)) return empty
  return children(query.data)
}
