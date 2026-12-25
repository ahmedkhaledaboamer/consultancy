import type { ParseKeys } from 'i18next'
import { useTranslation } from 'react-i18next'
import type { LocalizedText } from './types'

/** A text in both languages, for documents that are always bilingual. */
export function useBoth<N extends 'billing' | 'funds' | 'accounting' | 'hr' | 'portal'>(namespace: N) {
  // Only the language of the page is there from the start. Naming the language makes the page wait for each.
  const { i18n } = useTranslation(namespace, { lng: 'en' })
  useTranslation(namespace, { lng: 'ar' })
  return (key: ParseKeys<N>): LocalizedText => {
    const read = (language: string) => i18n.getFixedT(language, namespace)(key as never) as unknown as string
    return { en: read('en'), ar: read('ar') }
  }
}
