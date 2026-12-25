import { ApiError } from '@/lib/api-client'
import { documentsApi, uploadsApi } from './api'

/**
 * Uploads the file of a form, then saves the form with the id of the upload. `field` is the name of the
 * file in the form, so what the API says about the file appears there. An upload that ends up unused is cancelled.
 */
export async function withUpload<T>(file: File | null, field: string, save: (uploadId: string | null) => Promise<T>): Promise<T> {
  if (!file) return save(null)
  const { chunk_bytes } = await documentsApi.settings()
  let id: string | undefined
  try {
    try {
      const upload = await uploadsApi.start(file)
      id = upload.id
      let received = upload.received
      while (received < file.size) received = (await uploadsApi.sendPart(id, received, file.slice(received, received + chunk_bytes))).received
    } catch (error) {
      if (error instanceof ApiError && error.errors.file) throw new ApiError(error.status, error.message, { [field]: error.errors.file })
      throw error
    }
    return await save(id)
  } catch (error) {
    if (id) void uploadsApi.cancel(id).catch(() => {})
    throw error
  }
}
