import { BellIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { EmptyState, QueryView } from '@/components/common/states'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Skeleton } from '@/components/ui/skeleton'
import { useFormat } from '@/lib/use-format'
import { useMarkAllRead, useMarkRead, useNotifications } from './hooks'

export function NotificationsMenu() {
  const { t } = useTranslation()
  const format = useFormat()
  const [open, setOpen] = useState(false)
  const query = useNotifications()
  const markRead = useMarkRead()
  const markAll = useMarkAllRead()
  const unread = query.data?.meta.unread_count ?? 0
  const onError = () => toast.error(t('notifications.markFailed'))

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon-lg"
          className="relative"
          aria-label={query.data ? t('notifications.open', { count: unread }) : t('notifications.title')}
        >
          <BellIcon />
          {unread > 0 && (
            <span
              aria-hidden
              className="absolute end-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[0.6875rem] leading-none font-medium text-card"
            >
              {unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-88 max-w-[calc(100vw-1rem)] gap-0 p-0" aria-label={t('notifications.title')}>
        <div className="flex h-11 items-center justify-between border-b px-3">
          <h2 className="font-medium">{t('notifications.title')}</h2>
          {unread > 0 && (
            <Button variant="ghost" size="sm" disabled={markAll.isPending} onClick={() => markAll.mutate(undefined, { onError })}>
              {t('notifications.markAll')}
            </Button>
          )}
        </div>
        <div className="max-h-96 overflow-y-auto">
          <QueryView
            query={query}
            skeleton={<div className="grid gap-3 p-3">{[0, 1, 2].map((n) => <Skeleton key={n} className="h-12" />)}</div>}
            isEmpty={(list) => list.data.length === 0}
            empty={<EmptyState title={t('notifications.empty')} />}
          >
            {(list) => (
              <ul className="divide-y">
                {list.data.map((item) => (
                  <li key={item.id}>
                    <Link
                      to={item.url}
                      className="flex gap-2.5 px-3 py-2.5 outline-none hover:bg-muted focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                      onClick={() => {
                        setOpen(false)
                        if (!item.read) markRead.mutate(item.id, { onError })
                      }}
                    >
                      <span aria-hidden className={`mt-1.5 size-2 shrink-0 rounded-full ${item.read ? '' : 'bg-chart-1'}`} />
                      <span className="grid gap-0.5 text-sm">
                        <span className={item.read ? '' : 'font-medium'}>
                          {format.text(item.title)}
                          {!item.read && <span className="sr-only"> ({t('notifications.unread')})</span>}
                        </span>
                        <span className="text-muted-foreground">{format.text(item.body)}</span>
                        <time dateTime={item.created_at} className="text-xs text-muted-foreground">
                          {format.dateTime(item.created_at)}
                        </time>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </QueryView>
        </div>
      </PopoverContent>
    </Popover>
  )
}
