import { QueryClientProvider } from '@tanstack/react-query'
import { Direction } from 'radix-ui'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { onUnauthenticated } from '@/lib/api-client'
import { createQueryClient, endSession } from '@/lib/query-client'
import { storage } from '@/lib/storage'
import { THEME_KEY, ThemeContext, type Theme } from '@/lib/theme'
import { useFormat } from '@/lib/use-format'

const darkQuery = '(prefers-color-scheme: dark)'

function readTheme(): Theme {
  const saved = storage.get(THEME_KEY)
  return saved === 'light' || saved === 'dark' ? saved : 'system'
}

function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState(readTheme)
  const [systemDark, setSystemDark] = useState(() => window.matchMedia(darkQuery).matches)
  const resolvedTheme = theme === 'system' ? (systemDark ? 'dark' : 'light') : theme

  useEffect(() => {
    const media = window.matchMedia(darkQuery)
    const onChange = () => setSystemDark(media.matches)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', resolvedTheme === 'dark')
  }, [resolvedTheme])

  const setTheme = useCallback((next: Theme) => {
    storage.set(THEME_KEY, next)
    setThemeState(next)
  }, [])

  const value = useMemo(() => ({ theme, resolvedTheme, setTheme }) as const, [theme, resolvedTheme, setTheme])
  return <ThemeContext value={value}>{children}</ThemeContext>
}

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(createQueryClient)
  useEffect(() => onUnauthenticated(() => endSession(queryClient)), [queryClient])
  const { isRtl } = useFormat()
  const { t } = useTranslation()
  const dir = isRtl ? 'rtl' : 'ltr'
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <Direction.Provider dir={dir}>
          <TooltipProvider>{children}</TooltipProvider>
          <Toaster containerAriaLabel={t('notifications.messages')} dir={dir} position={isRtl ? 'bottom-left' : 'bottom-right'} />
        </Direction.Provider>
      </ThemeProvider>
    </QueryClientProvider>
  )
}
