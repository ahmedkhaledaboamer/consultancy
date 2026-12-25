import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useRef, useState } from 'react'
import { FormProvider, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { FormDialog } from '@/components/common/form-dialog'
import { Input } from '@/components/ui/input'
import { ClientMatterFields } from '@/features/matters/components/matter-fields'
import { useFormSubmit } from '@/lib/use-form-submit'
import { text } from '@/lib/validation'
import { TextField } from '@/components/common/fields'
import { useAddVersion, useCreateDocument, useDocumentSettings } from '../hooks'
import { checkContract, detailsShape, EMPTY_CONTRACT, toInput } from '../schemas'
import type { DocumentDetail, DocumentSettings, Place } from '../types'
import { useUploads, type Uploads } from '../use-uploads'
import { DocumentFields } from './document-fields'
import { UploadArea } from './upload-area'

const schema = z.object(detailsShape).superRefine(checkContract)

interface DialogProps {
  place: Place
  /** Files that were dropped on the page. */
  files: File[]
  /** Opened from a client or a matter, so both are known. */
  fixed?: boolean
  onClose: () => void
}

/** Uploads one or more files that share the same details. */
export function UploadDialog(props: DialogProps) {
  const settings = useDocumentSettings()
  return settings.data ? <UploadForm {...props} settings={settings.data} /> : null
}

/** Why the files cannot be saved yet. */
const problemOf = ({ busy, finished }: Uploads) =>
  busy ? ('uploader.waiting' as const) : finished.length === 0 ? ('uploader.none' as const) : undefined

const nameOf = (file: File) => file.name.replace(/\.[^.]+$/, '')

/** Starts the files that came with the dialog, once. */
function useFirstFiles(files: File[], add: (files: File[]) => void) {
  const start = useRef(() => add(files))
  useEffect(() => {
    const timer = setTimeout(() => files.length > 0 && start.current())
    return () => clearTimeout(timer)
    // The files are those that were dropped before the dialog opened.
  }, [files])
}

function UploadForm({ place, files, fixed = false, settings, onClose }: DialogProps & { settings: DocumentSettings }) {
  const { t } = useTranslation('documents')
  const uploads = useUploads(settings, true)
  const create = useCreateDocument()
  const [titles, setTitles] = useState<Record<string, string>>({})
  const [tried, setTried] = useState(false)
  const problem = problemOf(uploads)
  useFirstFiles(files, uploads.add)
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      client_id: place.client ?? '', matter_id: place.matter ?? '', folder_id: place.folder ?? '', category: '', confidential: false,
      has_contract: false, contract: EMPTY_CONTRACT,
    },
  })
  const single = uploads.items.length <= 1
  const dialog = useFormSubmit(
    form,
    async (values) => {
      const saved = uploads.finished.length
      for (const item of uploads.finished) {
        await create.mutateAsync({
          ...toInput({ ...values, has_contract: single && values.has_contract, title: titles[item.key]?.trim() || nameOf(item.file) }),
          upload_id: item.uploadId,
        })
        // A document that is saved leaves the list, so trying again after an error never saves it twice.
        uploads.release(item.key)
      }
      toast.success(t('uploader.saved', { count: saved }))
    },
    onClose,
  )
  return (
    <FormProvider {...form}>
      <FormDialog
        title={t('uploader.title')}
        submit={t('uploader.save', { count: Math.max(1, uploads.finished.length) })}
        {...dialog}
        dirty={uploads.items.length > 0}
        error={dialog.error ?? (tried && problem ? t(problem) : undefined)}
        onSubmit={(event) => {
          setTried(true)
          if (problem) event.preventDefault()
          else dialog.onSubmit(event)
        }}
        onClose={onClose}
      >
        <UploadArea uploads={uploads} settings={settings} multiple />
        {uploads.finished.map((item) => (
          <div key={item.key} className="grid gap-1.5">
            <label htmlFor={`title-${item.key}`} className="text-sm leading-none font-medium">
              {single ? t('fields.title') : t('uploader.titleOf', { name: item.file.name })}
            </label>
            <Input
              id={`title-${item.key}`}
              dir="auto"
              value={titles[item.key] ?? nameOf(item.file)}
              onChange={(event) => setTitles({ ...titles, [item.key]: event.target.value })}
            />
          </div>
        ))}
        {!fixed && <div className="grid gap-4 sm:grid-cols-2"><ClientMatterFields matterOptional openOnly /></div>}
        <DocumentFields withContract={single} />
        {!single && <p className="text-sm text-muted-foreground">{t('uploader.contractLater')}</p>}
      </FormDialog>
    </FormProvider>
  )
}

const versionSchema = z.object({ note: text })

export function VersionDialog({ document, onClose }: { document: DocumentDetail; onClose: () => void }) {
  const settings = useDocumentSettings()
  return settings.data ? <VersionForm document={document} settings={settings.data} onClose={onClose} /> : null
}

function VersionForm({ document, settings, onClose }: { document: DocumentDetail; settings: DocumentSettings; onClose: () => void }) {
  const { t } = useTranslation('documents')
  const uploads = useUploads(settings, false)
  const add = useAddVersion(document.id)
  const [tried, setTried] = useState(false)
  const problem = problemOf(uploads)
  const form = useForm({ resolver: zodResolver(versionSchema), defaultValues: { note: '' } })
  const dialog = useFormSubmit(
    form,
    async ({ note }) => {
      const item = uploads.finished[0]!
      await add.mutateAsync({ upload_id: item.uploadId!, note })
      uploads.release(item.key)
      toast.success(t('uploader.versionSaved'))
    },
    onClose,
  )
  return (
    <FormProvider {...form}>
      <FormDialog
        title={t('uploader.versionTitle')}
        description={document.status === 'approved' ? t('uploader.backToDraft') : undefined}
        submit={t('uploader.saveVersion')}
        {...dialog}
        dirty={uploads.items.length > 0}
        error={dialog.error ?? (tried && problem ? t(problem) : undefined)}
        onSubmit={(event) => {
          setTried(true)
          if (problem) event.preventDefault()
          else dialog.onSubmit(event)
        }}
        onClose={onClose}
      >
        <UploadArea uploads={uploads} settings={settings} multiple={false} />
        <TextField name="note" label={t('uploader.note')} optional />
      </FormDialog>
    </FormProvider>
  )
}
