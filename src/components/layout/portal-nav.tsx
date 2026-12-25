import { useTranslation } from 'react-i18next'
import { NavLink, useLocation } from 'react-router'
import { usePageTitle } from './use-section-title'

const PAGES = [
  { key: 'home', path: '/portal' },
  { key: 'matters', path: '/portal/matters' },
  { key: 'documents', path: '/portal/documents' },
  { key: 'invoices', path: '/portal/invoices' },
] as const

/** The four places a client needs. On a phone the row scrolls inside itself. */
export function PortalNav() {
  const { t } = useTranslation('portal')
  const { pathname } = useLocation()
  // The home page is the start of every other address, so the last match is the closest one.
  const current = PAGES.findLast(({ path }) => pathname === path || pathname.startsWith(`${path}/`))
  usePageTitle(current && t(`nav.${current.key}`))
  return (
    <nav aria-label={t('nav.label')} className="mx-auto max-w-5xl overflow-x-auto px-2">
      <ul className="flex">
        {PAGES.map((page) => (
          <li key={page.key}>
            <NavLink
              to={page.path}
              end={page.key === 'home'}
              className="block border-b-2 border-transparent px-3 py-2.5 text-sm whitespace-nowrap text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset aria-[current=page]:border-primary aria-[current=page]:font-medium aria-[current=page]:text-foreground"
            >
              {t(`nav.${page.key}`)}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
