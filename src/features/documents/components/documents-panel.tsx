import {
  ChevronRightIcon, FilePlus2Icon, FolderIcon, FolderPlusIcon, LayoutGridIcon, ListIcon, LockIcon, UploadIcon,
} from 'lucide-react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { FormProvider, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'
import { TextField } from '@/components/common/fields'
import { FilterBar, FilterSelect, MobileSort, SearchBox } from '@/components/common/filter-bar'
import { FormDialog } from '@/components/common/form-dialog'
import { MatterLink } from '@/components/common/matter-link'
import { Ref } from '@/components/common/money'
import { ServerTable } from '@/components/common/server-table'
import { EmptyState, QueryView } from '@/components/common/states'
import { Pagination } from '@/components/common/data-table'
import type { DataColumn } from '@/components/common/table-columns'
import { ViewSwitch } from '@/components/common/view-switch'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useCan } from '@/features/auth/hooks'
import { useFormat } from '@/lib/use-format'
import { useFormSubmit } from '@/lib/use-form-submit'
import { useList } from '@/lib/use-list-state'
import { useSavedView } from '@/lib/use-saved-view'
import { cn } from '@/lib/utils'
import { requiredText } from '@/lib/validation'
import { useAddFolder, useDocuments, useFolders } from '../hooks'
import { DOCUMENT_CATEGORIES, DOCUMENT_STATUSES, type DocumentRow, type FolderItem, type FolderView, type Place } from '../types'
import { AlertBadge, DocumentFlags, DocumentStatusBadge, FileKindIcon } from './badges'
import { UploadDialog } from './upload-dialog'

const VIEW_KEY = 'erp.documents.view'
const FILTERS = ['client', 'matter', 'folder', 'search', 'category', 'status', 'show'] as const

/** Folders and files. Inside a client or matter it starts there and cannot go above it. */
export function DocumentsPanel({ root }: { root?: Place }) {
  const { t } = useTranslation('documents')
  const can = useCan()
  const embedded = root !== undefined
  const { filters, sort = '-updated_at', page, set, reset } = useList(FILTERS, embedded)
  const [view, setView] = useSavedView(VIEW_KEY, ['list', 'grid'])
  const [dialog, setDialog] = useState<'folder' | File[]>()
  const [over, setOver] = useState(false)
  const place: Place = {
    client: filters.client || root?.client,
    matter: filters.matter || root?.matter,
    folder: filters.folder || undefined,
  }
  const folders = useFolders(place)
  const query = useDocuments({ ...filters, ...place, sort, page })
  const columns = useDocumentColumns({ withMatter: !root?.matter, withClient: !root })
  const canManage = can('documents.manage')
  const { search, category, status, show } = filters
  const filtered = Boolean(search || category || status || show)
  const go = (next: Place) => set({ client: next.client ?? '', matter: next.matter ?? '', folder: next.folder ?? '' })
  const templates = new URLSearchParams(Object.entries({ client: place.client, matter: place.matter }).filter((entry): entry is [string, string] => Boolean(entry[1])))

  return (
    // Dropping is a shortcut for the upload button.
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <section
      aria-label={t('title')}
      onDragOver={(event) => {
        if (!canManage || !event.dataTransfer.types.includes('Files')) return
        event.preventDefault()
        setOver(true)
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false)
      }}
      onDrop={(event) => {
        if (!canManage || event.dataTransfer.files.length === 0) return
        event.preventDefault()
        setOver(false)
        setDialog([...event.dataTransfer.files])
      }}
      className={cn('relative min-w-0 rounded-lg border bg-card', over && 'border-ring')}
    >
      {over && (
        <p className="pointer-events-none absolute inset-0 z-10 grid place-content-center rounded-lg bg-accent/90 font-medium">{t('dropHere')}</p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b p-3">
        <Breadcrumb view={folders.data} root={root} onGo={go} />
        <div className="flex flex-wrap gap-2">
          <ViewSwitch
            label={t('view.label')}
            view={view}
            onChange={setView}
            views={[
              { key: 'list', label: t('view.list'), icon: ListIcon },
              { key: 'grid', label: t('view.grid'), icon: LayoutGridIcon },
            ]}
          />
          {canManage && folders.data?.can_add && (
            <Button variant="outline" onClick={() => setDialog('folder')}><FolderPlusIcon />{t('newFolder')}</Button>
          )}
          {canManage && (
            <>
              <Button asChild variant="outline">
                <Link to={`/documents/templates?${templates}`}><FilePlus2Icon />{t('fromTemplate')}</Link>
              </Button>
              <Button onClick={() => setDialog([])}><UploadIcon />{t('upload')}</Button>
            </>
          )}
        </div>
      </div>
      <FilterBar
        filtered={filtered}
        onReset={() => (embedded ? reset() : set({ search: '', category: '', status: '', show: '' }))}
      >
        <SearchBox label={t('search')} value={search} onChange={(next) => set({ search: next })} />
        <FilterSelect
          label={t('fields.category')}
          all={t('allCategories')}
          value={category}
          options={DOCUMENT_CATEGORIES.map((value) => ({ value, label: t(`category.${value}`) }))}
          onChange={(next) => set({ category: next })}
        />
        <FilterSelect
          label={t('fields.status')}
          all={t('allStatuses')}
          value={status}
          options={DOCUMENT_STATUSES.map((value) => ({ value, label: t(`status.${value}`) }))}
          onChange={(next) => set({ status: next })}
        />
        <FilterSelect
          label={t('show')}
          all={t('showAll')}
          value={show}
          options={[{ value: 'ending', label: t('showEnding') }, { value: 'archived', label: t('showArchived') }]}
          onChange={(next) => set({ show: next })}
        />
        {view === 'list' && (
          <MobileSort
            value={sort}
            options={columns.filter((column) => column.enableSorting).map((column) => ({ value: column.id, label: column.meta.label }))}
            onChange={(next) => set({ sort: next })}
          />
        )}
      </FilterBar>
      {!filtered && <Folders query={folders} onOpen={(folder) => go(inside(place, folder))} />}
      {view === 'list' ? (
        <ServerTable label={t('title')} query={query} columns={columns} sort={sort} empty={t('empty')} onChange={set} />
      ) : (
        <QueryView
          query={query}
          skeleton={<div className="grid gap-3 p-4 sm:grid-cols-3">{[0, 1, 2].map((key) => <Skeleton key={key} className="h-32" />)}</div>}
          isEmpty={(result) => result.data.length === 0}
          empty={<EmptyState title={t('empty')} className="py-12" />}
        >
          {(result) => (
            <>
              <ul className={cn('grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4', query.isPlaceholderData && 'opacity-60')}>
                {result.data.map((document) => <DocumentCard key={document.id} document={document} />)}
              </ul>
              <Pagination meta={result.meta} onPageChange={(next) => set({ page: String(next) })} />
            </>
          )}
        </QueryView>
      )}
      {dialog === 'folder' && <FolderDialog place={place} onClose={() => setDialog(undefined)} />}
      {Array.isArray(dialog) && (
        <UploadDialog place={place} files={dialog} fixed={Boolean(root?.matter)} onClose={() => setDialog(undefined)} />
      )}
    </section>
  )
}

const inside = (place: Place, folder: FolderItem): Place => (folder.kind === 'client' ? { client: folder.id } : { ...place, [folder.kind]: folder.id })

function Breadcrumb({ view, root, onGo }: { view?: FolderView; root?: Place; onGo: (place: Place) => void }) {
  const { t } = useTranslation('documents')
  const format = useFormat()
  // The client or matter whose page this is stays the top.
  const hidden = root?.matter ? 2 : root?.client ? 1 : 0
  const steps = (view?.path ?? []).map((step, index, all) => ({
    label: format.text(step.name),
    place: Object.fromEntries(all.slice(0, index + 1).map(({ kind, id }) => [kind, id])) as Place,
  }))
  const trail = [{ label: t('allFolders'), place: {} as Place }, ...steps.slice(hidden)]
  return (
    <nav aria-label={t('path')} className="min-w-0">
      <ol className="flex flex-wrap items-center gap-1 text-sm">
        {trail.map((step, index) => (
          <li key={index} className="flex min-w-0 items-center gap-1">
            {index > 0 && <ChevronRightIcon aria-hidden className="size-3.5 shrink-0 text-muted-foreground rtl:-scale-x-100" />}
            {index === trail.length - 1 ? (
              <span aria-current="location" className="font-medium">{step.label}</span>
            ) : (
              <button type="button" onClick={() => onGo(step.place)} className="rounded-sm text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
                {step.label}
              </button>
            )}
          </li>
        ))}
      </ol>
    </nav>
  )
}

const FOLDERS_AT_FIRST = 6

function Folders({ query, onOpen }: { query: ReturnType<typeof useFolders>; onOpen: (folder: FolderItem) => void }) {
  const { t } = useTranslation(['documents', 'common'])
  const format = useFormat()
  const [all, setAll] = useState(false)
  const folders = query.data?.folders ?? []
  if (folders.length === 0) return null
  return (
    <div className="grid justify-items-start gap-2 border-b p-3">
      <ul aria-label={t('folders')} className="grid w-full gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {(all ? folders : folders.slice(0, FOLDERS_AT_FIRST)).map((folder) => (
          <li key={`${folder.kind}-${folder.id}`}>
            <button
              type="button"
              onClick={() => onOpen(folder)}
              className="flex w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-start text-sm outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <FolderIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{format.text(folder.name)}</span>
                <span className="text-muted-foreground">{t('count', { count: folder.count })}</span>
              </span>
              {folder.confidential && <LockIcon role="img" aria-label={t('common:confidential.badge')} className="size-3.5 shrink-0 text-muted-foreground" />}
            </button>
          </li>
        ))}
      </ul>
      {folders.length > FOLDERS_AT_FIRST && (
        <Button variant="ghost" size="sm" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? t('fewerFolders') : t('moreFolders', { total: format.number(folders.length) })}
        </Button>
      )}
    </div>
  )
}

export function DocumentTitle({ document }: { document: DocumentRow }) {
  const { t } = useTranslation('documents')
  const format = useFormat()
  if (document.restricted) {
    return (
      <span className="flex min-w-0 items-start gap-2">
        <LockIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <span>
          <span className="block font-medium">{t('restricted')} <Ref>{document.id}</Ref></span>
          <span className="block text-sm text-muted-foreground">{t('restrictedHint')}</span>
        </span>
      </span>
    )
  }
  return (
    <span className="flex min-w-0 items-start gap-2">
      <FileKindIcon kind={document.kind} className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <span className="min-w-0">
        <Link to={`/documents/${document.id}`} className="block font-medium whitespace-normal underline-offset-4 hover:underline">
          {format.text(document.title)}
        </Link>
        <span className="block text-sm break-all whitespace-normal text-muted-foreground"><bdi>{document.file_name}</bdi></span>
        <span className="mt-1 flex flex-wrap gap-1.5 empty:hidden"><DocumentFlags document={document} /></span>
      </span>
    </span>
  )
}

function useDocumentColumns({ withMatter, withClient }: { withMatter: boolean; withClient: boolean }): DataColumn<DocumentRow>[] {
  const { t } = useTranslation('documents')
  const format = useFormat()
  const text = { client: t('fields.client'), matter: t('fields.matter') }
  return [
    { id: 'title', meta: { label: t('fields.title') }, enableSorting: true, cell: ({ row }) => <DocumentTitle document={row.original} /> },
    ...(withClient
      ? [{ id: 'client', meta: { label: text.client }, enableSorting: true, cell: ({ row }) => <span className="whitespace-normal">{format.text(row.original.client.name)}</span> } satisfies DataColumn<DocumentRow>]
      : []),
    ...(withMatter
      ? [{ id: 'matter', meta: { label: text.matter }, enableSorting: false, cell: ({ row }) => <span className="whitespace-normal">{row.original.matter ? <MatterLink matter={row.original.matter} /> : '—'}</span> } satisfies DataColumn<DocumentRow>]
      : []),
    { id: 'category', meta: { label: t('fields.category') }, enableSorting: false, cell: ({ row }) => t(`category.${row.original.category}`) },
    {
      id: 'status', meta: { label: t('fields.status') }, enableSorting: true,
      cell: ({ row: { original } }) => original.restricted ? '—' : (
        <span className="inline-flex flex-wrap gap-1.5 max-md:justify-end">
          <DocumentStatusBadge status={original.status} />
          {original.alert && original.alert.state !== 'expired' && <AlertBadge alert={original.alert} />}
        </span>
      ),
    },
    { id: 'version', meta: { label: t('fields.version'), align: 'end' }, enableSorting: false, cell: ({ row: { original } }) => (original.restricted ? '—' : format.number(original.version)) },
    { id: 'updated_at', meta: { label: t('fields.updated') }, enableSorting: true, cell: ({ row }) => format.date(row.original.updated_at) },
  ]
}

function DocumentCard({ document }: { document: DocumentRow }) {
  const { t } = useTranslation('documents')
  const format = useFormat()
  return (
    <li className="grid content-between gap-3 rounded-lg border p-3 text-sm">
      <DocumentTitle document={document} />
      <div className="flex flex-wrap items-center justify-between gap-2 text-muted-foreground">
        <span>{t(`category.${document.category}`)} · {format.date(document.updated_at)}</span>
        {!document.restricted && <DocumentStatusBadge status={document.status} />}
      </div>
      {!document.restricted && document.alert && document.alert.state !== 'expired' && <div><AlertBadge alert={document.alert} /></div>}
    </li>
  )
}

const folderSchema = z.object({ name: requiredText })

function FolderDialog({ place, onClose }: { place: Place; onClose: () => void }) {
  const { t } = useTranslation(['documents', 'common'])
  const add = useAddFolder()
  const form = useForm({ resolver: zodResolver(folderSchema), defaultValues: { name: '' } })
  const dialog = useFormSubmit(
    form,
    async ({ name }) => {
      await add.mutateAsync({ name, client_id: place.client ?? '', matter_id: place.matter ?? '' })
      toast.success(t('folderAdded'))
    },
    onClose,
  )
  return (
    <FormProvider {...form}>
      <FormDialog title={t('newFolder')} submit={t('common:actions.add')} {...dialog} onClose={onClose}>
        <TextField name="name" label={t('folderName')} />
      </FormDialog>
    </FormProvider>
  )
}
