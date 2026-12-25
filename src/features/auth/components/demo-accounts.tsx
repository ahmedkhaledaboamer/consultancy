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
    <section aria-labelledby="demo-title" className="mt-8 border-t pt-6">
      <h2 id="demo-title" className="font-medium">
        {t('demo.title')}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">{t('demo.description', { code: '123456' })}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {ROLES.map((role) => (
          <Button
            key={role}
            type="button"
            variant="outline"
            onClick={() => onSelect(`${role}@epixaura.example`, DEMO_PASSWORD)}
          >
            {t(`common:roles.${role}`)}
          </Button>
        ))}
      </div>
    </section>
  )
}
