import type { FieldError } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { ApiError, NETWORK_ERROR } from '@/lib/api-client'

type ValidationKey =
  | 'validation.emailRequired'
  | 'validation.emailInvalid'
  | 'validation.passwordRequired'
  | 'validation.codeInvalid'

/** Zod messages are translation keys; messages from the server are already translated. */
export function useAuthErrors() {
  const { t } = useTranslation(['auth', 'common'])
  return {
    field: (error: FieldError | undefined): string | undefined => {
      if (!error?.message) return undefined
      return error.type === 'server' ? error.message : t(`auth:${error.message as ValidationKey}`)
    },
    form: (error: unknown, fallback: string): string =>
      error instanceof ApiError && error.status === NETWORK_ERROR
        ? t('common:states.networkDescription')
        : fallback,
  }
}
