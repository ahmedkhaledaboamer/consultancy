import { useState } from 'react'
import { toast } from 'sonner'
import { saveFile } from './save-file'
import { useApiErrorMessage } from './use-form-errors'

/** Fetches a file and hands it to the browser. A refusal is shown in the words of the API. */
export function useDownload() {
  const errorMessage = useApiErrorMessage()
  const [busy, setBusy] = useState(false)
  const download = async (file: Promise<Blob>, name: string) => {
    setBusy(true)
    try {
      saveFile(await file, name)
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }
  return { busy, download }
}
