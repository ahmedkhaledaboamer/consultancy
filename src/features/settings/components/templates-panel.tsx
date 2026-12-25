import { FilePlusIcon, PlusIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { ActionDialog } from '@/components/common/action-dialog'
import { Note } from '@/components/common/note'
import { EmptyState, QueryView } from '@/components/common/states'
import { StatusBadge } from '@/components/common/status-badge'
import { RowsSkeleton, Widget } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { useCan } from '@/features/auth/hooks'
import { useFormat } from '@/lib/use-format'
import { useSettingsTemplates, useSetTemplateActive } from '../hooks'
import type { TemplateItem } from '../types'

export function TemplatesPanel() {
  const { t } = useTranslation(['settings', 'documents'])
  const format = useFormat()
  const can = useCan()
  const [switching, setSwitching] = useState<TemplateItem>()
  const save = useSetTemplateActive()
  const manage = can('settings.manage')
  const kind = switching?.active ? 'retire' : 'restore'
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <Note tone="warning">{t('templates.note')}</Note>
      <Widget
        title={t('tabs.templates')}
        action={
          <div className="flex flex-wrap justify-end gap-2">
            {can('documents.manage') && <Button asChild variant="outline"><Link to="/documents/templates"><FilePlusIcon />{t('templates.use')}</Link></Button>}
            {manage && <Button asChild><Link to="/settings/templates/new"><PlusIcon />{t('templates.new')}</Link></Button>}
          </div>
        }
      >
        <QueryView query={useSettingsTemplates()} skeleton={<RowsSkeleton />} isEmpty={(list) => list.data.length === 0} empty={<EmptyState title={t('templates.empty')} />}>
          {(list) => (
            <ul className="divide-y border-t text-sm">
              {list.data.map((template) => {
                const name = format.text(template.name)
                return (
                  <li key={template.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-4 py-3">
                    <div className="min-w-0 flex-1 basis-64">
                      <p className="flex flex-wrap items-center gap-2">
                        {manage
                          ? <Link to={`/settings/templates/${template.id}`} aria-label={t('templates.edit', { name })} className="font-medium text-primary underline-offset-4 hover:underline">{name}</Link>
                          : <span className="font-medium">{name}</span>}
                        <StatusBadge tone={template.active ? 'success' : 'neutral'}>{t(template.active ? 'templates.inUse' : 'templates.retired')}</StatusBadge>
                      </p>
                      <p className="text-muted-foreground">{format.text(template.description)}</p>
                      <p className="text-muted-foreground">
                        {t(`documents:category.${template.category}`)} · {t(`templates.languages.${template.language}`)} · {template.updated
                          ? t('templates.changedBy', { name: format.text(template.updated.by.name), date: format.date(template.updated.at) })
                          : t('templates.original')}
                      </p>
                    </div>
                    {manage && (
                      <Button variant="outline" size="sm" aria-label={t(template.active ? 'templates.retireOf' : 'templates.restoreOf', { name })} onClick={() => setSwitching(template)}>
                        {t(template.active ? 'templates.retire' : 'templates.restore')}
                      </Button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </QueryView>
      </Widget>
      {switching && (
        <ActionDialog
          title={t(`templates.${kind}Title`)}
          description={t(`templates.${kind}Text`)}
          confirm={t(`templates.${kind}`)}
          facts={[{ label: t('templates.details'), value: format.text(switching.name) }]}
          onConfirm={async () => {
            await save.mutateAsync({ id: switching.id, active: !switching.active })
            toast.success(t(switching.active ? 'templates.retiredDone' : 'templates.restoredDone'))
          }}
          onClose={() => setSwitching(undefined)}
        />
      )}
    </div>
  )
}
