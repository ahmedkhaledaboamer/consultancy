import { zodResolver } from '@hookform/resolvers/zod'
import {
  ArchiveIcon, ArchiveRestoreIcon, ChevronDownIcon, DownloadIcon, EyeIcon, GlobeIcon, GlobeLockIcon, PencilIcon, RotateCcwIcon, UploadIcon,
} from 'lucide-react'
import { useState } from 'react'
import { FormProvider, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'
import { ActionDialog } from '@/components/common/action-dialog'
import { DetailsList } from '@/components/common/details-list'
import { TextField } from '@/components/common/fields'
import { FormDialog } from '@/components/common/form-dialog'
import { MatterLink, MatterName } from '@/components/common/matter-link'
import { Money, Ref } from '@/components/common/money'
import { Note } from '@/components/common/note'
import { ReasonDialog } from '@/components/common/reason-dialog'
import { QueryView } from '@/components/common/states'
import { RowsSkeleton, Widget } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useCan } from '@/features/auth/hooks'
import { formatFileSize } from '@/lib/file-size'
import { useDownload } from '@/lib/use-download'
import { useFormSubmit } from '@/lib/use-form-submit'
import { useApiErrorMessage } from '@/lib/use-form-errors'
import { useFormat } from '@/lib/use-format'
import { documentsApi } from '../api'
import { AlertBadge, DocumentFlags, DocumentStatusBadge } from '../components/badges'
import { DocumentFields } from '../components/document-fields'
import { Preview } from '../components/preview'
import { VersionDialog } from '../components/upload-dialog'
import {
  useArchiveDocument, useDocument, useDocumentStatus, useRestoreVersion, useShareDocument, useUnarchiveDocument, useUpdateDocument,
} from '../hooks'
import { documentDefaults, documentSchema, toInput } from '../schemas'
import type { DocumentDetail, DocumentVersion, StoredDocumentStatus } from '../types'

export function DocumentPage() {
  const id = useParams().id!
  return (
    <QueryView page query={useDocument(id)} skeleton={<RowsSkeleton />}>
      {(document) => <DocumentView key={document.id} document={document} />}
    </QueryView>
  )
}

type Dialog = 'edit' | 'version' | 'sign' | 'share' | 'stop' | 'archive' | { restore: number }

function DocumentView({ document }: { document: DocumentDetail }) {
  const { t } = useTranslation(['documents', 'common'])
  const format = useFormat()
  const errorMessage = useApiErrorMessage()
  const [shown, setShown] = useState<number>()
  const { busy: downloading, download } = useDownload()
  const [dialog, setDialog] = useState<Dialog>()
  const status = useDocumentStatus(document.id)
  const share = useShareDocument(document.id)
  const archive = useArchiveDocument(document.id)
  const unarchive = useUnarchiveDocument(document.id)
  const restore = useRestoreVersion(document.id)
  const version = document.versions.find((v) => v.number === shown) ?? document.versions[0]!
  const close = () => setDialog(undefined)
  const { can } = document

  const save = ({ number, file_name }: DocumentVersion) => void download(documentsApi.file(document.id, number), file_name)
  const changeStatus = async (next: StoredDocumentStatus) => {
    await status.mutateAsync(next)
    toast.success(t('statusSaved', { status: t(`status.${next}`) }))
  }
  const facts = [
    { label: t('share.document'), value: format.text(document.title) },
    { label: t('fields.client'), value: format.text(document.client.name) },
  ]

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <header className="grid gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm text-muted-foreground"><Ref>{document.id}</Ref></p>
            <h1 className="text-2xl font-semibold text-balance">{format.text(document.title)}</h1>
          </div>
          <div className="flex flex-wrap gap-2">
            {document.allowed_statuses.length > 0 && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" disabled={status.isPending}>{t('changeStatus')}<ChevronDownIcon /></Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  <DropdownMenuLabel>{t('moveTo')}</DropdownMenuLabel>
                  {document.allowed_statuses.map((next) => (
                    <DropdownMenuItem
                      key={next}
                      onSelect={() => (next === 'signed' ? setDialog('sign') : void changeStatus(next).catch((error: unknown) => toast.error(errorMessage(error))))}
                    >
                      {t(`status.${next}`)}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            {can.edit && <Button variant="outline" onClick={() => setDialog('edit')}><PencilIcon />{t('edit')}</Button>}
            {can.share && (
              <Button variant="outline" onClick={() => setDialog(document.shared_with_client ? 'stop' : 'share')}>
                {document.shared_with_client ? <GlobeLockIcon /> : <GlobeIcon />}
                {t(document.shared_with_client ? 'share.stop' : 'share.action')}
              </Button>
            )}
            {can.archive && !document.archived && <Button variant="outline" onClick={() => setDialog('archive')}><ArchiveIcon />{t('archive.action')}</Button>}
            {can.archive && document.archived && (
              <Button
                disabled={unarchive.isPending}
                onClick={() => unarchive.mutate(undefined, {
                  onSuccess: () => toast.success(t('archive.restored')),
                  onError: (error) => toast.error(errorMessage(error)),
                })}
              >
                <ArchiveRestoreIcon />{t('archive.restore')}
              </Button>
            )}
            {can.upload_version && <Button onClick={() => setDialog('version')}><UploadIcon />{t('uploader.versionTitle')}</Button>}
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <DocumentStatusBadge status={document.status} />
          <DocumentFlags document={document} />
          {document.alert && <AlertBadge alert={document.alert} endsOn={document.contract?.ends_on ?? undefined} />}
        </div>
      </header>
      {document.archive && (
        <Note tone="locked">
          {t('archive.note', { name: format.text(document.archive.by.name), date: format.date(document.archive.at), reason: format.text(document.archive.reason) })}
        </Note>
      )}
      <div className="grid items-start gap-4 lg:gap-6 xl:grid-cols-[minmax(0,1fr)_26rem]">
        <Preview
          documentId={document.id}
          version={version}
          latest={version.number === document.version}
          downloading={downloading}
          onDownload={() => save(version)}
          onShowCurrent={() => setShown(undefined)}
        />
        <div className="grid min-w-0 gap-4 lg:gap-6">
          <DocumentDetails document={document} />
          <Widget title={t('versions.title')}>
            <ol className="divide-y border-t text-sm">
              {document.versions.map((entry) => {
                const current = entry.number === document.version
                return (
                  <li key={entry.number} aria-current={entry.number === version.number || undefined} className="grid gap-1 px-4 py-3 aria-[current]:bg-muted/60">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium">
                        {t('versions.number', { number: entry.number })}
                        {current && <span className="ms-1.5 font-normal text-muted-foreground">({t('versions.current')})</span>}
                      </span>
                      <span className="flex gap-1">
                        <Button variant="ghost" size="icon-sm" aria-pressed={entry.number === version.number} aria-label={t('versions.viewOf', { number: entry.number })} onClick={() => setShown(entry.number)}><EyeIcon /></Button>
                        <Button variant="ghost" size="icon-sm" disabled={downloading} aria-label={t('downloadOf', { number: entry.number })} onClick={() => save(entry)}><DownloadIcon /></Button>
                        {can.upload_version && !current && (
                          <Button variant="ghost" size="icon-sm" aria-label={t('versions.restoreOf', { number: entry.number })} onClick={() => setDialog({ restore: entry.number })}><RotateCcwIcon /></Button>
                        )}
                      </span>
                    </div>
                    <p className="break-all text-muted-foreground"><bdi>{entry.file_name}</bdi>, {formatFileSize(entry.size, format.language)}</p>
                    {entry.restored_from !== null && <p>{t('versions.restoredFrom', { number: entry.restored_from })}</p>}
                    {format.text(entry.note) && <p><bdi>{format.text(entry.note)}</bdi></p>}
                    <p className="text-muted-foreground">{format.text(entry.uploaded_by.name)} · {format.dateTimeFull(entry.uploaded_at)}</p>
                  </li>
                )
              })}
            </ol>
          </Widget>
        </div>
      </div>
      {dialog === 'edit' && <EditDialog document={document} onClose={close} />}
      {dialog === 'version' && <VersionDialog document={document} onClose={close} />}
      {dialog === 'sign' && (
        <ActionDialog title={t('signTitle')} description={t('signDescription')} confirm={t('sign')} facts={facts} onConfirm={() => changeStatus('signed')} onClose={close} />
      )}
      {dialog === 'share' && (
        <ActionDialog
          title={t('share.title')}
          description={t('share.description')}
          confirm={t('share.confirm')}
          facts={facts}
          onConfirm={async () => {
            await share.mutateAsync(true)
            toast.success(t('share.done'))
          }}
          onClose={close}
        >
          {document.confidential && <Note tone="warning" className="text-start">{t('share.confidential')}</Note>}
        </ActionDialog>
      )}
      {dialog === 'stop' && (
        <ActionDialog
          title={t('share.stopTitle')}
          description={t('share.stopDescription')}
          confirm={t('share.stop')}
          facts={facts}
          onConfirm={async () => {
            await share.mutateAsync(false)
            toast.success(t('share.stopped'))
          }}
          onClose={close}
        />
      )}
      {dialog === 'archive' && (
        <ReasonDialog
          title={t('archive.title')}
          description={t('archive.description')}
          submit={t('archive.action')}
          onSubmit={async (reason) => {
            await archive.mutateAsync(reason)
            toast.success(t('archive.done'))
          }}
          onClose={close}
        />
      )}
      {typeof dialog === 'object' && (
        <ActionDialog
          title={t('versions.restoreTitle', { number: dialog.restore })}
          description={`${t('versions.restoreDescription')}${document.status === 'approved' ? ` ${t('uploader.backToDraft')}` : ''}`}
          confirm={t('versions.restore')}
          onConfirm={async () => {
            await restore.mutateAsync(dialog.restore)
            setShown(undefined)
            toast.success(t('versions.restored'))
          }}
          onClose={close}
        />
      )}
    </div>
  )
}

function DocumentDetails({ document }: { document: DocumentDetail }) {
  const { t } = useTranslation('documents')
  const format = useFormat()
  const can = useCan()
  const { contract, client, matter } = document
  const clientName = format.text(client.name)
  return (
    <>
      <Widget title={t('details')}>
        <DetailsList
          items={[
            { label: t('fields.client'), value: can('clients.view') ? <Link to={`/clients/${client.id}`} className="text-primary underline-offset-4 hover:underline">{clientName}</Link> : clientName },
            { label: t('fields.matter'), value: matter && (can('matters.view') ? <MatterLink matter={matter} /> : <MatterName matter={matter} />) },
            { label: t('fields.category'), value: t(`category.${document.category}`) },
            { label: t('fields.folder'), value: document.folder ? format.text(document.folder.name) : t('fields.noFolder') },
            { label: t('fields.created'), value: format.date(document.created_at) },
            { label: t('fields.createdBy'), value: format.text(document.created_by.name) },
            ...(document.shared ? [{ label: t('shared'), value: t('share.by', { name: format.text(document.shared.by.name), date: format.date(document.shared.at) }), wide: true }] : []),
          ]}
        />
      </Widget>
      {contract && (
        <Widget title={t('contract.title')}>
          {document.alert && (
            <div className="px-4 pb-3">
              <Note tone="warning">
                <span className="font-medium">{t('alert.title')}</span>{' '}
                {document.alert.state === 'expired'
                  ? t('alert.expired', { date: format.date(contract.ends_on!) })
                  : `${t(`alert.${document.alert.state}`, { date: format.date((document.alert.state === 'notice' && document.alert.notice_by) || contract.ends_on!) })} (${t('alert.days', { count: document.alert.days_remaining })})`}
              </Note>
            </div>
          )}
          <DetailsList
            items={[
              { label: t('contract.parties'), value: format.text(contract.parties), wide: true },
              { label: t('contract.starts'), value: format.date(contract.starts_on) },
              { label: t('contract.ends'), value: contract.ends_on && format.date(contract.ends_on) },
              { label: t('contract.notice'), value: contract.renewal_notice_days?.toString() },
              { label: t('contract.value'), value: contract.value && <Money value={contract.value} /> },
            ]}
          />
        </Widget>
      )}
    </>
  )
}

function EditDialog({ document, onClose }: { document: DocumentDetail; onClose: () => void }) {
  const { t } = useTranslation(['documents', 'common'])
  const format = useFormat()
  const update = useUpdateDocument(document.id)
  const form = useForm({
    resolver: zodResolver(documentSchema),
    defaultValues: documentDefaults(document, format.text(document.title), document.contract ? format.text(document.contract.parties) : ''),
  })
  const dialog = useFormSubmit(
    form,
    async (values) => {
      await update.mutateAsync(toInput(values))
      toast.success(t('saved'))
    },
    onClose,
  )
  return (
    <FormProvider {...form}>
      <FormDialog title={t('edit')} submit={t('common:actions.save')} {...dialog} onClose={onClose}>
        <TextField name="title" label={t('fields.title')} />
        <DocumentFields />
      </FormDialog>
    </FormProvider>
  )
}
