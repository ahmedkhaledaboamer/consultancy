import { SearchIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { visibleNavigation } from '@/components/layout/navigation'
import { ErrorState } from '@/components/common/states'
import { Button } from '@/components/ui/button'
import { Command, CommandDialog, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { useCan } from '@/features/auth/hooks'
import { useDebounced } from '@/lib/use-debounced'
import { useFormat } from '@/lib/use-format'
import type { SearchType } from './api'
import { MIN_QUERY_LENGTH, useSearch } from './hooks'

const PATHS: Record<SearchType, string> = {
  client: '/clients',
  matter: '/matters',
  case: '/cases',
  hearing: '/hearings',
  deadline: '/deadlines',
  advocate: '/advocates',
  invoice: '/billing/invoices',
  document: '/documents',
  task: '/tasks',
  entry: '/accounting/entries',
  employee: '/hr/employees',
}
const TYPES = Object.keys(PATHS) as SearchType[]

export function GlobalSearch() {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // event.code keeps the shortcut working on an Arabic keyboard layout.
      if (event.code === 'KeyK' && (event.ctrlKey || event.metaKey)) {
        event.preventDefault()
        setOpen((value) => !value)
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <>
      <Button
        variant="outline"
        size="lg"
        aria-keyshortcuts="Control+K"
        aria-label={t('search.open')}
        className="font-normal text-muted-foreground md:w-64 md:justify-start"
        onClick={() => setOpen(true)}
      >
        <SearchIcon />
        <span className="hidden md:inline">{t('search.open')}</span>
        <kbd dir="ltr" className="ms-auto hidden rounded border px-1.5 font-sans text-xs md:inline">
          Ctrl K
        </kbd>
      </Button>
      <CommandDialog
        open={open}
        onOpenChange={setOpen}
        title={t('search.title')}
        description={t('search.description')}
        className="sm:max-w-xl"
      >
        {open && <SearchPanel onClose={() => setOpen(false)} />}
      </CommandDialog>
    </>
  )
}

function SearchPanel({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const format = useFormat()
  const can = useCan()
  const navigate = useNavigate()
  const [input, setInput] = useState('')
  const typed = input.trim()
  const query = useDebounced(typed)
  const results = useSearch(query)

  const longEnough = typed.length >= MIN_QUERY_LENGTH
  const hits = longEnough ? (results.data ?? []) : []
  const pages = visibleNavigation(can)
    .flatMap((group) => group.items)
    .filter((item) => t(`nav.${item.key}`).toLowerCase().includes(typed.toLowerCase()))
  const settled = query === typed && results.isSuccess && !results.isPlaceholderData

  const go = (path: string) => {
    onClose()
    void navigate(path)
  }

  return (
    // The API does the matching, so cmdk must not filter again.
    <Command shouldFilter={false} label={t('search.title')}>
      <CommandInput value={input} onValueChange={setInput} placeholder={t('search.placeholder')} />
      <CommandList className="max-h-96">
        {TYPES.map((type) => {
          const rows = hits.filter((hit) => hit.type === type)
          return rows.length > 0 ? (
            <CommandGroup key={type} heading={t(`search.types.${type}`)}>
              {rows.map((hit) => (
                <CommandItem key={hit.id} value={`${type}:${hit.id}`} onSelect={() => go(`${PATHS[type]}/${hit.id}`)} className="[&>svg:last-child]:hidden">
                  <span className="flex-1 truncate">{format.text(hit.title)}</span>
                  <bdi className="shrink-0 text-xs text-muted-foreground tabular-nums">{hit.reference}</bdi>
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null
        })}
        {pages.length > 0 && (
          <CommandGroup heading={t('search.pages')}>
            {pages.map((item) => (
              <CommandItem key={item.key} value={`page:${item.key}`} onSelect={() => go(item.path)} className="[&>svg:last-child]:hidden">
                <item.icon aria-hidden />
                {t(`nav.${item.key}`)}
              </CommandItem>
            ))}
          </CommandGroup>
        )}
      </CommandList>
      <div role="status" className="px-3 text-sm text-muted-foreground">
        {!longEnough && <p className="py-3">{t('search.minimum')}</p>}
        {longEnough && !settled && !results.isError && <p className="py-3">{t('states.loading')}</p>}
        {longEnough && settled && hits.length === 0 && pages.length === 0 && (
          <p className="py-3">{t('search.empty', { query: typed })}</p>
        )}
      </div>
      {longEnough && results.isError && <ErrorState error={results.error} onRetry={() => void results.refetch()} />}
    </Command>
  )
}
