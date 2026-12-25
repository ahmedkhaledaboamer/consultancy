import { useTranslation } from 'react-i18next'
import { useFormat } from './use-format'

export function useFileSize() {
  const { t } = useTranslation()
  const format = useFormat()
  return (bytes: number) =>
    bytes < 1024 * 1024
      ? t('files.kilobytes', { size: format.number(Math.max(1, Math.round(bytes / 1024))) })
      : t('files.megabytes', { size: format.number((bytes / 1024 / 1024).toFixed(1)) })
}
