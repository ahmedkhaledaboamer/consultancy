import { CloudAlertIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { StateMessage } from '@/components/common/states'
import { Button } from '@/components/ui/button'

export function CrashPage() {
  const { t } = useTranslation()
  return (
    <StateMessage
      role="alert"
      heading="h1"
      icon={CloudAlertIcon}
      title={t('states.crashTitle')}
      description={t('states.crashDescription')}
      action={<Button onClick={() => window.location.reload()}>{t('states.reload')}</Button>}
      className="min-h-svh"
    />
  )
}
