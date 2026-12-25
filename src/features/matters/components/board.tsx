import { LockIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useFormat } from '@/lib/use-format'
import { cn } from '@/lib/utils'
import type { BoardColumn, MatterListItem, MatterStatus } from '../types'
import { StatusMenu } from './status-menu'
import { useStatusFlow } from './use-status-flow'

export function Board({ columns, busy }: { columns: BoardColumn[]; busy: boolean }) {
  const { t } = useTranslation('matters')
  const [dragged, setDragged] = useState<MatterListItem>()
  const [over, setOver] = useState<MatterStatus>()
  const { request, dialogs } = useStatusFlow()

  const stop = () => {
    setDragged(undefined)
    setOver(undefined)
  }

  return (
    <>
      <div
        role="region"
        aria-label={t('board.label')}
        // The board scrolls sideways inside its own box, so it must be reachable by keyboard.
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        className={cn('flex snap-x scroll-px-3 items-start gap-3 overflow-x-auto p-3 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset', busy && 'opacity-60')}
      >
        {columns.map((column) => {
          const accepts = dragged?.allowed_statuses.includes(column.status) ?? false
          return (
            // Dragging is only a shortcut: the menu on every card does the same by keyboard and touch.
            // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
            <section
              key={column.status}
              aria-label={t(`status.${column.status}`)}
              data-status={column.status}
              onDragOver={(event) => {
                if (!accepts) return
                event.preventDefault()
                setOver(column.status)
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(undefined)
              }}
              onDrop={(event) => {
                event.preventDefault()
                if (dragged && accepts) request(dragged, column.status)
                stop()
              }}
              className={cn(
                'w-[17rem] shrink-0 snap-start rounded-lg border border-transparent bg-muted transition-opacity xl:w-auto xl:min-w-48 xl:flex-1',
                dragged && !accepts && dragged.status !== column.status && 'opacity-50',
                accepts && 'border-dashed border-input',
                over === column.status && 'border-solid border-ring bg-accent',
              )}
            >
              <h2 className="flex items-center justify-between px-3 py-2.5 text-sm font-medium">
                {t(`status.${column.status}`)}
                <span className="font-normal text-muted-foreground tabular-nums">{column.total}</span>
              </h2>
              {column.matters.length === 0 ? (
                <p className="px-3 pb-4 text-sm text-muted-foreground">{t('board.empty')}</p>
              ) : (
                <ul className="grid max-h-[65svh] gap-2 overflow-y-auto px-2 pb-2">
                  {column.matters.map((matter) => (
                    <BoardCard
                      key={matter.id}
                      matter={matter}
                      dragging={dragged?.id === matter.id}
                      onDragStart={() => setDragged(matter)}
                      onDragEnd={stop}
                      onMove={(status) => request(matter, status)}
                    />
                  ))}
                  {column.total > column.matters.length && (
                    <li className="px-1 text-sm text-muted-foreground">
                      {t('board.more', { count: column.total - column.matters.length })}
                    </li>
                  )}
                </ul>
              )}
            </section>
          )
        })}
      </div>
      {dialogs}
    </>
  )
}

function BoardCard({
  matter,
  dragging,
  onDragStart,
  onDragEnd,
  onMove,
}: {
  matter: MatterListItem
  dragging: boolean
  onDragStart: () => void
  onDragEnd: () => void
  onMove: (status: MatterStatus) => void
}) {
  const { t } = useTranslation(['matters', 'common'])
  const format = useFormat()
  const movable = matter.allowed_statuses.length > 0
  return (
    // The menu below is the accessible way to move a card.
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <li
      draggable={movable}
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = 'move'
        event.dataTransfer.setData('text/plain', matter.id)
        onDragStart()
      }}
      onDragEnd={onDragEnd}
      className={cn('grid gap-1.5 rounded-md border bg-card p-3 text-sm', movable && 'cursor-grab', dragging && 'opacity-50')}
    >
      <div className="flex items-center flex-wrap justify-between gap-x-2 text-xs text-muted-foreground">
        <bdi dir="ltr" className="whitespace-nowrap">{matter.id}</bdi>
        {matter.confidential && (
          <span className="inline-flex items-center gap-1">
            <LockIcon aria-hidden className="size-3" />
            {t('common:confidential.badge')}
          </span>
        )}
      </div>
      <Link to={`/matters/${matter.id}`} draggable={false} className="font-medium underline-offset-4 hover:underline">
        {format.text(matter.title)}
      </Link>
      <p className="text-muted-foreground">{format.text(matter.client.name)}</p>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {matter.type ? `${t(`type.${matter.type}`)} · ` : ''}
          {format.text(matter.lead.name)}
        </p>
        <StatusMenu matter={matter} compact onSelect={onMove} />
      </div>
    </li>
  )
}
