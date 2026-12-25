import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { ApiError } from '@/lib/api-client'
import { useApiErrorMessage } from '@/lib/use-form-errors'
import { useChangeStatus } from '../hooks'
import type { MatterListItem, MatterStatus } from '../types'
import { BlockedDialog, type Refusal } from './blocked-dialog'
import { CloseDialog } from './close-dialog'

type Target = Pick<MatterListItem, 'id' | 'client'>

/**
 * The one way to change a status, whether from the board, a menu or a button. Closing asks for the
 * checklist first, and a refusal opens an explanation. Render `dialogs` once.
 */
export function useStatusFlow(onDone?: () => void) {
  const { t } = useTranslation('matters')
  const errorMessage = useApiErrorMessage()
  const change = useChangeStatus()
  const [closing, setClosing] = useState<Target>()
  const [refusal, setRefusal] = useState<Refusal>()

  const done = (status: MatterStatus) => {
    toast.success(t('statusChanged', { status: t(`status.${status}`) }))
    onDone?.()
  }

  const request = (matter: Target, status: MatterStatus) => {
    if (status === 'closed') {
      setClosing(matter)
      return
    }
    change.mutate(
      { id: matter.id, status },
      {
        onSuccess: () => done(status),
        onError: (error) => {
          if (error instanceof ApiError && error.status === 422) setRefusal({ matter, status, errors: error.errors })
          else toast.error(errorMessage(error))
        },
      },
    )
  }

  return {
    request,
    pending: change.isPending,
    dialogs: (
      <>
        {closing && (
          <CloseDialog
            matterId={closing.id}
            onClose={() => setClosing(undefined)}
            onSubmit={async (input) => {
              await change.mutateAsync({ id: closing.id, ...input })
              done('closed')
            }}
          />
        )}
        {refusal && <BlockedDialog refusal={refusal} onClose={() => setRefusal(undefined)} />}
      </>
    ),
  }
}
