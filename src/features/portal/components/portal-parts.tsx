import {
  CircleCheckIcon, CircleDashedIcon, ClockAlertIcon, DownloadIcon, EyeIcon, SendIcon, Undo2Icon, type LucideIcon,
} from 'lucide-react'
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { DateTimeText } from '@/components/common/date-text'
import { Money, Ref } from '@/components/common/money'
import { QueryView } from '@/components/common/states'
import { StatusBadge, type Tone } from '@/components/common/status-badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { FILE_ICONS } from '@/features/documents/file-icons'
import { useDownload } from '@/lib/use-download'
import { useFileSize } from '@/lib/use-file-size'
import { useFormat } from '@/lib/use-format'
import { portalApi } from '../api'
import { usePortalDocumentFile } from '../hooks'
import type { PortalDocument, PortalHearing, PortalInvoice, PortalInvoiceStatus, PortalMatter } from '../types'

const INVOICE: Record<PortalInvoiceStatus, { tone: Tone; icon: LucideIcon }> = {
  due: { tone: 'neutral', icon: SendIcon },
  partially_paid: { tone: 'warning', icon: CircleDashedIcon },
  overdue: { tone: 'danger', icon: ClockAlertIcon },
  paid: { tone: 'success', icon: CircleCheckIcon },
  credited: { tone: 'neutral', icon: Undo2Icon },
}

export function PortalInvoiceBadge({ status }: { status: PortalInvoiceStatus }) {
  const { t } = useTranslation('portal')
  return <StatusBadge {...INVOICE[status]}>{t(`invoices.status.${status}`)}</StatusBadge>
}

const MATTER = { open: 'success', on_hold: 'warning', closed: 'neutral' } as const

export function PortalMatterBadge({ status }: { status: PortalMatter['status'] }) {
  const { t } = useTranslation('portal')
  return <StatusBadge tone={MATTER[status]}>{t(`matters.status.${status}`)}</StatusBadge>
}

const Empty = ({ text }: { text: string }) => <p className="border-t px-4 py-6 text-sm text-muted-foreground">{text}</p>

export function InvoiceRows({ invoices }: { invoices: PortalInvoice[] }) {
  const { t } = useTranslation('portal')
  const format = useFormat()
  if (invoices.length === 0) return <Empty text={t('invoices.empty')} />
  return (
    <ul className="divide-y border-t text-sm">
      {invoices.map((invoice) => (
        <li key={invoice.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1.5 px-4 py-3">
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2">
              <Link to={`/portal/invoices/${invoice.id}`} className="font-medium text-primary underline-offset-4 hover:underline"><Ref>{invoice.id}</Ref></Link>
              <PortalInvoiceBadge status={invoice.status} />
            </p>
            <p>{format.text(invoice.matter.title)}</p>
            <p className="text-muted-foreground">{t('invoices.due')} {format.date(invoice.due_on)}</p>
          </div>
          <div className="text-end">
            <p className="font-medium"><Money value={invoice.total} /></p>
            {invoice.balance !== '0.00' && <p className="text-muted-foreground">{t('invoices.balance')} <Money value={invoice.balance} /></p>}
          </div>
        </li>
      ))}
    </ul>
  )
}

export function DocumentRows({ documents, showMatter = true }: { documents: PortalDocument[]; showMatter?: boolean }) {
  const { t } = useTranslation('portal')
  const format = useFormat()
  const size = useFileSize()
  const [open, setOpen] = useState<PortalDocument>()
  if (documents.length === 0) return <Empty text={t('documents.empty')} />
  return (
    <>
      <ul className="divide-y border-t text-sm">
        {documents.map((document) => {
          const title = format.text(document.title)
          const Icon = FILE_ICONS[document.kind]
          // The browser shows pictures, and PDF files where it has a viewer. Word files are for download.
          const canShow = document.kind === 'image' || (document.kind === 'pdf' && navigator.pdfViewerEnabled)
          return (
            <li key={document.id} className="flex flex-wrap items-start gap-x-3 gap-y-2 px-4 py-3">
              <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1 basis-52">
                <p className="font-medium"><bdi>{title}</bdi></p>
                {showMatter && document.matter && <p>{format.text(document.matter.title)}</p>}
                <p className="text-muted-foreground">{t('documents.shared', { date: format.date(document.shared_at) })} · {size(document.size)}</p>
              </div>
              <div className="flex gap-1.5">
                {canShow && <Button variant="outline" size="icon" aria-label={t('documents.view', { title })} onClick={() => setOpen(document)}><EyeIcon /></Button>}
                <DownloadButton document={document} />
              </div>
            </li>
          )
        })}
      </ul>
      {open && <ViewDialog document={open} onClose={() => setOpen(undefined)} />}
    </>
  )
}

function DownloadButton({ document }: { document: PortalDocument }) {
  const { t } = useTranslation('portal')
  const format = useFormat()
  const { busy, download } = useDownload()
  const save = () => void download(portalApi.documentFile(document.id), document.file_name)
  return <Button variant="outline" size="icon" disabled={busy} aria-label={t('documents.download', { title: format.text(document.title) })} onClick={save}><DownloadIcon /></Button>
}

function ViewDialog({ document, onClose }: { document: PortalDocument; onClose: () => void }) {
  const format = useFormat()
  const title = format.text(document.title)
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-4xl" aria-describedby={undefined}>
        <DialogTitle className="pe-8 leading-snug"><bdi>{title}</bdi></DialogTitle>
        <QueryView query={usePortalDocumentFile(document.id)} skeleton={<Skeleton className="h-96" />}>
          {(file) => <FileView file={file} kind={document.kind} title={title} />}
        </QueryView>
      </DialogContent>
    </Dialog>
  )
}

function FileView({ file, kind, title }: { file: Blob; kind: PortalDocument['kind']; title: string }) {
  // The address of the file lives as long as the element that shows it.
  const source = useCallback((element: HTMLIFrameElement | HTMLImageElement | null) => {
    if (!element) return undefined
    const url = URL.createObjectURL(file)
    element.src = url
    return () => URL.revokeObjectURL(url)
  }, [file])
  return kind === 'pdf'
    // The PDF viewer of the browser does not start in a sandbox. The API has checked that this is a PDF.
    // oxlint-disable-next-line react/iframe-missing-sandbox
    ? <iframe ref={source} title={title} className="h-[70svh] w-full rounded-md border bg-card" />
    : <img ref={source} alt={title} className="mx-auto max-h-[70svh] rounded-md" />
}

export function HearingRows({ hearings, showMatter = false }: { hearings: PortalHearing[]; showMatter?: boolean }) {
  const { t } = useTranslation('portal')
  const format = useFormat()
  if (hearings.length === 0) return <Empty text={t('matters.noHearings')} />
  return (
    <div className="border-t text-sm">
      <ul className="divide-y">
        {hearings.map((hearing) => (
          <li key={hearing.id} className="px-4 py-3">
            <p className="font-medium"><DateTimeText value={hearing.starts_at} /></p>
            <p>{format.text(hearing.type)} · {format.text(hearing.court)}</p>
            {showMatter && <p className="text-muted-foreground"><Link to={`/portal/matters/${hearing.matter.id}`} className="text-primary underline-offset-4 hover:underline">{format.text(hearing.matter.title)}</Link></p>}
          </li>
        ))}
      </ul>
      <p className="border-t px-4 py-2.5 text-muted-foreground">{t('matters.hearingNote')}</p>
    </div>
  )
}
