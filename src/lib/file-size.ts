import type { Language } from './format'

const LOCALES = { en: 'en-AE-u-nu-latn', ar: 'ar-AE-u-nu-latn' }

/** "1.4 MB" */
export function formatFileSize(bytes: number, language: Language): string {
  const unit = bytes >= 1024 * 1024 ? 'megabyte' : 'kilobyte'
  const size = unit === 'megabyte' ? bytes / (1024 * 1024) : Math.max(1, bytes / 1024)
  return new Intl.NumberFormat(LOCALES[language], {
    style: 'unit', unit, maximumFractionDigits: unit === 'megabyte' ? 1 : 0,
  }).format(size)
}
