import type { FieldError } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { ApiError, NETWORK_ERROR } from '@/lib/api-client'
import type { ValidationKey } from '@/lib/validation'

/** Messages from the server arrive translated; messages from Zod are keys. */
export function useFieldError() {
  const { t } = useTranslation()
  return (error: Pick<FieldError, 'type' | 'message'> | undefined): string | undefined => {
    if (!error?.message) return undefined
    return error.type === 'server' ? error.message : t(`validation.${error.message as ValidationKey}`)
  }
}

/** What to tell the user when saving fails. Below 500 the API explains itself. */
export function useApiErrorMessage() {
  const { t } = useTranslation()
  return (error: unknown): string => {
    if (!(error instanceof ApiError)) return t('states.saveFailed')
    if (error.status === NETWORK_ERROR) return t('states.networkDescription')
    return error.status < 500 && error.message ? error.message : t('states.saveFailed')
  }
}
