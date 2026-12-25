import { zodResolver } from '@hookform/resolvers/zod'
import type { UseQueryResult } from '@tanstack/react-query'
import { DownloadIcon, FileTextIcon, UploadIcon } from 'lucide-react'
import { useState } from 'react'
import { FormProvider, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { DateText } from '@/components/common/date-text'
import { FileField } from '@/components/common/file-field'
import { FormDialog } from '@/components/common/form-dialog'
import { EmptyState, QueryView } from '@/components/common/states'
import { RowsSkeleton, Widget } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { AttachedFileName } from '@/features/advocates/components/attached-file-name'
import type { AttachedFile } from '@/features/advocates/types'
import { useFileSize } from '@/lib/use-file-size'
import { useFormat } from '@/lib/use-format'
import { useSubmit } from '@/lib/use-submit'
import { documentSchema } from '../schemas'

type Kind = 'case' | 'judgment' | 'proof' | 'agreement' | 'advocate'

/** The files of a case or an advocate. */
export function DocumentsPanel({
  query,
  description,
  onAdd,
  onDownload,
}: {
  query: UseQueryResult<AttachedFile[]>
  description?: string
  /** Leave it out when the user may not add files. */
  onAdd?: (file: File) => Promise<unknown>
  /** For files that have no page in the documents module. */
  onDownload?: (file: AttachedFile) => Promise<unknown>
}) {
  const { t } = useTranslation('cases')
  const format = useFormat()
  const size = useFileSize()
  const [adding, setAdding] = useState(false)
  return (
    <Widget
      title={t('documents.title')}
      description={description ?? t('documents.description')}
      action={onAdd && (
        <Button variant="outline" onClick={() => setAdding(true)}>
          <UploadIcon />
          {t('documents.add')}
        </Button>
      )}
    >
      <QueryView
        query={query}
        skeleton={<RowsSkeleton />}
        isEmpty={(rows) => rows.length === 0}
        empty={<EmptyState title={t('documents.empty')} />}
      >
        {(rows) => (
          <ul className="divide-y border-t">
            {rows.map((file) => (
              <li key={file.id} className="flex items-start gap-3 px-4 py-3 text-sm">
                <FileTextIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <p className="font-medium break-words"><AttachedFileName file={file} /></p>
                  <p className="text-muted-foreground">
                    {t(`documents.kind.${file.kind as Kind}`)} · {size(file.size)}
                  </p>
                </div>
                <div className="text-end text-muted-foreground">
                  <p><DateText value={file.uploaded_at} /></p>
                  <p>{t('documents.by', { name: format.text(file.uploaded_by.name) })}</p>
                </div>
                {!file.document_id && onDownload && (
                  <Button variant="ghost" size="icon" aria-label={t('documents.download', { name: file.name })} onClick={() => void onDownload(file)}>
                    <DownloadIcon />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </QueryView>
      {adding && onAdd && <AddDocumentDialog onAdd={onAdd} onClose={() => setAdding(false)} />}
    </Widget>
  )
}

function AddDocumentDialog({ onAdd, onClose }: { onAdd: (file: File) => Promise<unknown>; onClose: () => void }) {
  const { t } = useTranslation('cases')
  const form = useForm({ resolver: zodResolver(documentSchema), defaultValues: { file: null as File | null } })
  const { error, submit, pending } = useSubmit(form, async ({ file }) => {
    await onAdd(file!)
    toast.success(t('documents.added'))
    onClose()
  })
  return (
    <FormProvider {...form}>
      <FormDialog
        title={t('documents.add')}
        description={t('documents.description')}
        submit={t('documents.add')}
        dirty={form.formState.isDirty}
        pending={pending}
        error={error}
        onSubmit={submit}
        onClose={onClose}
      >
        <FileField name="file" label={t('documents.file')} />
      </FormDialog>
    </FormProvider>
  )
}
