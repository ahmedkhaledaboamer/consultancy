import { CircleAlertIcon, CircleCheckIcon, RotateCwIcon, UploadIcon, XIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { env } from '@/lib/env'
import { formatFileSize } from '@/lib/file-size'
import { useFormat } from '@/lib/use-format'
import { cn } from '@/lib/utils'
import type { DocumentSettings } from '../types'
import type { UploadItem, Uploads } from '../use-uploads'

/** Drop zone, file button and the progress of every file. The button does the same as dropping. */
export function UploadArea({ uploads, settings, multiple }: { uploads: Uploads; settings: DocumentSettings; multiple: boolean }) {
  const { t } = useTranslation('documents')
  const format = useFormat()
  const id = useId()
  const [over, setOver] = useState(false)
  const size = formatFileSize(settings.max_bytes, format.language)
  return (
    <div className="grid gap-3">
      <div
        data-testid="drop-zone"
        onDragOver={(event) => {
          event.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault()
          // The page underneath takes dropped files too.
          event.stopPropagation()
          setOver(false)
          uploads.add([...event.dataTransfer.files])
        }}
        className={cn(
          'grid justify-items-center gap-2 rounded-lg border border-dashed border-input px-4 py-5 text-center text-sm has-focus-visible:ring-3 has-focus-visible:ring-ring/50',
          over && 'border-solid border-ring bg-accent',
        )}
      >
        <UploadIcon aria-hidden className="size-5 text-muted-foreground" />
        <p className="flex flex-wrap items-center justify-center gap-x-1.5">
          {t(multiple ? 'uploader.drop' : 'uploader.dropOne')}
          <label htmlFor={id} className="cursor-pointer font-medium text-primary underline underline-offset-4">
            {t(multiple ? 'uploader.browse' : 'uploader.browseOne')}
          </label>
        </p>
        <input
          id={id}
          type="file"
          multiple={multiple}
          accept={settings.extensions.map((extension) => `.${extension}`).join(',')}
          aria-describedby={`${id}-limits`}
          onChange={(event) => {
            uploads.add([...(event.target.files ?? [])])
            event.target.value = ''
          }}
          className="sr-only"
        />
        <p id={`${id}-limits`} className="text-muted-foreground">
          <bdi dir="ltr" className="uppercase">{settings.extensions.join(', ')}</bdi>
          {' · '}
          {t('uploader.upTo', { size })}
          {env.isMocked('documents') && <span className="block">{t('uploader.session')}</span>}
        </p>
      </div>
      {uploads.items.length > 0 && (
        <ul aria-label={t('uploader.files')} className="divide-y rounded-lg border">
          {uploads.items.map((item) => <UploadRow key={item.key} item={item} uploads={uploads} />)}
        </ul>
      )}
    </div>
  )
}

function UploadRow({ item, uploads }: { item: UploadItem; uploads: Uploads }) {
  const { t } = useTranslation('documents')
  const { language, number } = useFormat()
  const { name } = item.file
  const percent = Math.floor((item.received / Math.max(1, item.file.size)) * 100)
  const failed = item.state === 'failed' || item.state === 'refused'
  return (
    <li className="grid gap-1.5 px-3 py-2.5 text-sm">
      <div className="flex items-center gap-2">
        {item.state === 'done' && <CircleCheckIcon aria-hidden className="size-4 shrink-0 text-success" />}
        {failed && <CircleAlertIcon aria-hidden className="size-4 shrink-0 text-destructive" />}
        <span className="min-w-0 flex-1 truncate font-medium"><bdi>{name}</bdi></span>
        <span className="shrink-0 text-muted-foreground">{formatFileSize(item.file.size, language)}</span>
        {(item.state === 'failed' || item.state === 'cancelled') && (
          <Button type="button" variant="ghost" size="icon-sm" aria-label={t('uploader.retry', { name })} onClick={() => uploads.retry(item)}>
            <RotateCwIcon />
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={t(item.state === 'uploading' ? 'uploader.cancel' : 'uploader.remove', { name })}
          onClick={() => (item.state === 'uploading' ? uploads.cancel(item) : uploads.remove(item))}
        >
          <XIcon />
        </Button>
      </div>
      {item.state === 'uploading' && (
        <progress aria-label={t('uploader.progress', { name })} max={100} value={percent} className="h-1.5 w-full overflow-hidden rounded-full accent-primary" />
      )}
      <p role={failed ? 'alert' : undefined} className={cn('text-muted-foreground', failed && 'text-destructive')}>
        {failed
          ? item.error
          : item.state === 'uploading'
            ? t('uploader.uploading', { percent: `\u2066${number(percent)}%\u2069` })
            : t(item.state === 'done' ? 'uploader.done' : 'uploader.cancelled')}
      </p>
    </li>
  )
}
