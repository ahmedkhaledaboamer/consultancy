import { DownloadIcon } from 'lucide-react'
import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { DetailsList } from '@/components/common/details-list'
import { QueryView, StateMessage } from '@/components/common/states'
import { Widget } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { formatFileSize } from '@/lib/file-size'
import { useFormat } from '@/lib/use-format'
import { useDocumentFile } from '../hooks'
import type { DocumentVersion } from '../types'
import { FILE_ICONS } from '../file-icons'

/** Shows the file for as long as the element is on the page, then gives the memory back. */
function useFileSource(file: Blob) {
  return useCallback(
    (element: HTMLIFrameElement | HTMLImageElement | null) => {
      if (!element) return undefined
      const url = URL.createObjectURL(file)
      element.src = url
      return () => URL.revokeObjectURL(url)
    },
    [file],
  )
}

export function Preview({
  documentId, version, latest, downloading, onDownload, onShowCurrent,
}: {
  documentId: string
  version: DocumentVersion
  latest: boolean
  downloading: boolean
  onDownload: () => void
  onShowCurrent: () => void
}) {
  const { t } = useTranslation('documents')
  const { language } = useFormat()
  const canShow = version.kind === 'image' || (version.kind === 'pdf' && navigator.pdfViewerEnabled)
  const file = useDocumentFile(documentId, version.number, canShow)
  return (
    <Widget
      title={t('preview.title')}
      description={t('preview.version', { number: version.number })}
      action={<Button variant="outline" disabled={downloading} onClick={onDownload}><DownloadIcon />{t('download')}</Button>}
    >
      {!latest && (
        <p className="flex flex-wrap items-center gap-x-2 border-t bg-warning-soft px-4 py-2 text-sm text-warning">
          {t('preview.old')}
          <button type="button" onClick={onShowCurrent} className="font-medium underline underline-offset-4">{t('preview.current')}</button>
        </p>
      )}
      {canShow ? (
        <div className="border-t bg-muted p-2">
          <QueryView query={file} skeleton={<Skeleton className="h-96" />}>
            {(blob) => <PreviewFile file={blob} version={version} />}
          </QueryView>
        </div>
      ) : (
        <div className="border-t pt-4">
          <StateMessage icon={FILE_ICONS[version.kind]} title={t(version.kind === 'pdf' ? 'preview.noViewer' : 'preview.none')} />
          <DetailsList items={[{ label: t('fields.file'), value: version.file_name, ltr: true }, { label: t('fields.size'), value: formatFileSize(version.size, language) }]} />
        </div>
      )}
    </Widget>
  )
}

function PreviewFile({ file, version }: { file: Blob; version: DocumentVersion }) {
  const { t } = useTranslation('documents')
  const source = useFileSource(file)
  const name = t('preview.image', { name: version.file_name })
  return version.kind === 'pdf'
    // The PDF viewer of the browser does not start in a sandbox. The API has checked that this is a PDF.
    // oxlint-disable-next-line react/iframe-missing-sandbox
    ? <iframe ref={source} title={name} className="h-[70svh] w-full rounded-md border bg-card" />
    : <img ref={source} alt={name} className="mx-auto max-h-[70svh] rounded-md" />
}
