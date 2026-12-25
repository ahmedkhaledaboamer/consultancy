import i18n, { type BackendModule } from 'i18next'
import { initReactI18next } from 'react-i18next'
import { storage } from '@/lib/storage'
import type { defaultNS as DefaultNS } from './resources'

type Language = 'en' | 'ar'
type Loaders = Record<string, () => Promise<object>>

// The browser only downloads the language it shows. The files of one language become one chunk, see vite.config.ts.
const files: Record<Language, Loaders> = {
  en: import.meta.glob<object>('./locales/en/*.json', { import: 'default' }),
  ar: import.meta.glob<object>('./locales/ar/*.json', { import: 'default' }),
}
const namespaces = Object.keys(files.en).map((path) => path.slice('./locales/en/'.length, -'.json'.length))

const backend: BackendModule = {
  type: 'backend',
  init: () => undefined,
  read: async (language, namespace) => files[language as Language][`./locales/${language}/${namespace}.json`]!(),
}

const defaultNS: typeof DefaultNS = 'common'

export const LANGUAGE_KEY = 'erp.lang'

function syncDocument(language: string) {
  document.documentElement.lang = language
  document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr'
}

i18n.on('languageChanged', (language) => {
  syncDocument(language)
  storage.set(LANGUAGE_KEY, language)
})

/** Resolves once the texts of the first language are there. Wait for it before showing anything. */
export const i18nReady = i18n.use(backend).use(initReactI18next).init({
  lng: storage.get(LANGUAGE_KEY) === 'ar' ? 'ar' : 'en',
  // Both languages have the same keys (see locales.test.ts), so the other one is never needed as a fallback.
  fallbackLng: false,
  supportedLngs: ['en', 'ar'],
  ns: namespaces,
  defaultNS,
  interpolation: { escapeValue: false },
})

export default i18n
