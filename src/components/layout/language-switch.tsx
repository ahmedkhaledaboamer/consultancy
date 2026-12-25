import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { useFormat } from '@/lib/use-format'

export function LanguageSwitch() {
  const { t, i18n } = useTranslation()
  const { isRtl } = useFormat()
  const next = isRtl ? 'en' : 'ar'
  return (
    <Button
      variant="ghost"
      size="lg"
      lang={next}
      title={t('header.switchLanguage')}
      onClick={() => void i18n.changeLanguage(next)}
    >
      {isRtl ? 'English' : 'العربية'}
    </Button>
  )
}
