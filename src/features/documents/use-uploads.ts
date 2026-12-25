import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError, NETWORK_ERROR } from '@/lib/api-client'
import { formatFileSize } from '@/lib/file-size'
import { useFormat } from '@/lib/use-format'
import { uploadsApi } from './api'
import type { DocumentSettings } from './types'

export interface UploadItem {
  key: string
  file: File
  state: 'uploading' | 'done' | 'failed' | 'cancelled' | 'refused'
  /** How much the server has confirmed. */
  received: number
  uploadId?: string
  error?: string
}

// The server forgets unfinished uploads by itself, so a failure here changes nothing for the user.
const cancelOnServer = (id: string) => void uploadsApi.cancel(id).catch(() => {})

/**
 * Sends files in parts, so progress is what the server has confirmed, and a retry goes on from there.
 * Files that are left behind when the form closes are cancelled.
 */
export function useUploads(settings: DocumentSettings, multiple: boolean) {
  const { t } = useTranslation(['documents', 'common'])
  const { language } = useFormat()
  const [items, setItems] = useState<UploadItem[]>([])
  const running = useRef(new Map<string, AbortController>())
  /** Uploads on the server that no document uses yet. */
  const unused = useRef(new Map<string, string>())
  const nextKey = useRef(0)

  const change = (key: string, values: Partial<UploadItem>) =>
    setItems((current) => current.map((item) => (item.key === key ? { ...item, ...values } : item)))

  useEffect(() => {
    const [active, left] = [running.current, unused.current]
    return () => {
      active.forEach((controller) => controller.abort())
      left.forEach(cancelOnServer)
    }
  }, [])

  const refusal = (file: File): string | undefined => {
    const extension = file.name.split('.').pop()!.toLowerCase()
    if (!settings.extensions.includes(extension)) return t('uploader.wrongType')
    if (file.size === 0) return t('uploader.emptyFile')
    if (file.size > settings.max_bytes) return t('uploader.tooLarge', { size: formatFileSize(settings.max_bytes, language) })
    return undefined
  }

  const explain = (error: unknown) => {
    if (error instanceof ApiError && error.status === NETWORK_ERROR) return t('common:states.networkDescription')
    // The storage explains itself when it is full, which is not a fault of the server.
    if (error instanceof ApiError && (error.status < 500 || error.status === 507) && error.message) {
      return error.errors.file?.[0] ?? error.message
    }
    return t('common:states.saveFailed')
  }

  const send = async (item: UploadItem) => {
    const controller = new AbortController()
    running.current.set(item.key, controller)
    let { uploadId, received } = item
    try {
      if (!uploadId) {
        uploadId = (await uploadsApi.start(item.file, controller.signal)).id
        received = 0
        unused.current.set(item.key, uploadId)
        change(item.key, { uploadId, received })
      }
      while (received < item.file.size) {
        const part = item.file.slice(received, received + settings.chunk_bytes)
        received = (await uploadsApi.sendPart(uploadId, received, part, controller.signal)).received
        change(item.key, { received })
      }
      change(item.key, { state: 'done' })
    } catch (error) {
      if (controller.signal.aborted) return
      // Refused by the server for good: the next attempt has to start from the beginning.
      const again = error instanceof ApiError && error.status >= 400 && error.status < 500 ? { uploadId: undefined, received: 0 } : {}
      change(item.key, { state: 'failed', error: explain(error), ...again })
    } finally {
      running.current.delete(item.key)
    }
  }

  const drop = (item: UploadItem) => {
    running.current.get(item.key)?.abort()
    if (item.uploadId) cancelOnServer(item.uploadId)
    unused.current.delete(item.key)
  }

  return {
    items,
    busy: items.some((item) => item.state === 'uploading'),
    finished: items.filter((item) => item.state === 'done'),
    add: (files: File[]) => {
      const added = (multiple ? files : files.slice(0, 1)).map((file): UploadItem => {
        const error = refusal(file)
        return { key: String(nextKey.current++), file, received: 0, state: error ? 'refused' : 'uploading', error }
      })
      if (!multiple) items.forEach(drop)
      setItems((current) => (multiple ? [...current, ...added] : added))
      for (const item of added) if (item.state === 'uploading') void send(item)
    },
    cancel: (item: UploadItem) => {
      drop(item)
      change(item.key, { state: 'cancelled', uploadId: undefined, received: 0 })
    },
    retry: (item: UploadItem) => {
      const next: UploadItem = { ...item, state: 'uploading', error: undefined }
      change(item.key, next)
      void send(next)
    },
    remove: (item: UploadItem) => {
      drop(item)
      setItems((current) => current.filter((other) => other.key !== item.key))
    },
    /** Saved files belong to a document now, so they must not be cancelled any more. */
    release: (key: string) => {
      unused.current.delete(key)
      setItems((current) => current.filter((item) => item.key !== key))
    },
  }
}

export type Uploads = ReturnType<typeof useUploads>
