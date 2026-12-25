import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { env } from '@/lib/env'
import { ROLES } from '@/lib/permissions'

const DEMO_PASSWORD = 'password'

/** Shown only while the mock API handles signing in. */
export function DemoAccounts({ onSelect }: { onSelect: (email: string, password: string) => void }) {
  const { t } = useTranslation(['auth', 'common'])
  // The first check is settled while building, so the real site does not even contain the demo accounts.
  if (!(import.meta.env.DEV || import.meta.env.VITE_DEMO_BUILD === 'true') || !env.demoAccounts) return null
  return (
    <section aria-labelledby="demo-title" className="mt-6 text-center">
      <h2 id="demo-title" className="flex items-center gap-3 text-sm font-medium before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">
        {t('demo.title')}
      </h2>
      <p className="mt-1.5 text-sm text-balance text-muted-foreground">{t('demo.description', { code: '123456' })}</p>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {ROLES.map((role) => (
          <Button
            key={role}
            type="button"
            variant="outline"
            className="px-1 text-[0.8125rem]"
            onClick={() => onSelect(`${role}@epixaura.example`, DEMO_PASSWORD)}
          >
            {t(`common:roles.${role}`)}
          </Button>
        ))}
      </div>
    </section>
  )
}
