import { PanelLeftCloseIcon, PanelLeftOpenIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useMatch } from 'react-router'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useCan } from '@/features/auth/hooks'
import { useFormat } from '@/lib/use-format'
import { cn } from '@/lib/utils'
import { FirmMark } from './firm-mark'
import { visibleNavigation, type NavItem } from './navigation'

function SidebarLink({ item, collapsed, onNavigate }: { item: NavItem; collapsed: boolean; onNavigate?: () => void }) {
  const { t } = useTranslation()
  const { isRtl } = useFormat()
  const label = t(`nav.${item.key}`)
  // Not NavLink: its className function breaks when the tooltip merges its own props.
  const active = useMatch(`${item.path}/*`) !== null
  const link = (
    <Link
      to={item.path}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex h-9 items-center gap-2.5 rounded-md px-2.5 text-sm outline-none hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring',
        collapsed && 'justify-center px-0',
        active && 'bg-sidebar-accent font-medium text-sidebar-accent-foreground [&>svg]:text-sidebar-primary',
      )}
    >
      <item.icon aria-hidden className="size-4 shrink-0" />
      <span className={cn('truncate', collapsed && 'sr-only')}>{label}</span>
    </Link>
  )
  if (!collapsed) return link
  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side={isRtl ? 'left' : 'right'}>{label}</TooltipContent>
    </Tooltip>
  )
}

export function SidebarContent({ collapsed = false, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const { t } = useTranslation()
  const can = useCan()
  return (
    <>
      <div className={cn('flex h-14 shrink-0 items-center px-4', collapsed && 'justify-center px-0')}>
        <FirmMark compact={collapsed} />
      </div>
      <nav aria-label={t('nav.main')} className="flex-1 overflow-y-auto px-2 pb-4">
        {visibleNavigation(can).map((group) => (
          <div key={group.key} className="mt-4 first:mt-2">
            <h2 className={cn('px-2.5 pb-1 text-xs text-sidebar-muted', collapsed && 'sr-only')}>
              {t(`nav.groups.${group.key}`)}
            </h2>
            <ul className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
              {group.items.map((item) => (
                <li key={item.key}>
                  <SidebarLink item={item} collapsed={collapsed} onNavigate={onNavigate} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
    </>
  )
}

export function Sidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const { t } = useTranslation()
  const Icon = collapsed ? PanelLeftOpenIcon : PanelLeftCloseIcon
  return (
    <aside
      className={cn(
        'sticky top-0 hidden h-svh shrink-0 flex-col bg-sidebar text-sidebar-foreground transition-[width] lg:flex',
        collapsed ? 'w-16' : 'w-70',
      )}
    >
      <SidebarContent collapsed={collapsed} />
      <div className={cn('flex border-t border-sidebar-border p-2', collapsed ? 'justify-center' : 'justify-end')}>
        <Button
          variant="ghost"
          size="icon-lg"
          aria-expanded={!collapsed}
          aria-label={t(collapsed ? 'nav.expand' : 'nav.collapse')}
          onClick={onToggle}
          className="text-sidebar-muted hover:bg-sidebar-accent hover:text-sidebar-accent-foreground aria-expanded:bg-transparent aria-expanded:text-sidebar-muted aria-expanded:hover:bg-sidebar-accent"
        >
          <Icon className="rtl:-scale-x-100" />
        </Button>
      </div>
    </aside>
  )
}
