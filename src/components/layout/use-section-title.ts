import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'
import { navigation } from './navigation'

/** Names the page in the browser tab, in the history and for screen readers. */
export function usePageTitle(name: string | undefined): void {
  const { t } = useTranslation()
  const firm = t('firm.name')
  const title = name ? `${name} | ${firm}` : firm
  useEffect(() => {
    document.title = title
    return () => {
      document.title = firm
    }
  }, [title, firm])
}

/** The section of the staff application that the address belongs to. */
export function useSectionTitle(): void {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const item = navigation.flatMap((group) => group.items).find(({ path }) => pathname === path || pathname.startsWith(`${path}/`))
  usePageTitle(item && t(`nav.${item.key}`))
}
