import { PencilIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { DetailsList } from '@/components/common/details-list'
import { Note } from '@/components/common/note'
import { Notice } from '@/components/common/notice'
import { QueryView } from '@/components/common/states'
import { StatusBadge } from '@/components/common/status-badge'
import { RowsSkeleton, Widget } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { useCan } from '@/features/auth/hooks'
import { FIRM_PARTS, firmValues, scriptOf } from '../firm-fields'
import { useFirm } from '../hooks'

export function FirmPanel() {
  const { t } = useTranslation(['settings', 'common'])
  const can = useCan()
  return (
    <QueryView query={useFirm()} skeleton={<RowsSkeleton />}>
      {(firm) => {
        const values = firmValues(firm)
        return (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
            {firm.placeholder && <Notice tone="warning" title={t('firm.placeholder')} />}
            <Note>{t('firm.note')}</Note>
            {can('settings.manage') && <Button asChild variant="outline" className="justify-self-end"><Link to="/settings/firm/edit"><PencilIcon />{t('firm.edit')}</Link></Button>}
            {FIRM_PARTS.map((part) => (
              <Widget key={part.key} title={t(`firm.${part.key}`)} description={part.key === 'bank' ? t('firm.bankHint') : undefined}>
                <DetailsList
                  items={part.fields.map((field) => ({
                    label: t(`firm.fields.${field}`),
                    value: (
                      <span className="inline-flex flex-wrap items-center gap-2">
                        {field === 'emirate'
                          ? t(`common:emirates.${firm.emirate}`)
                          : <bdi dir={scriptOf(field) === 'arabic' ? 'rtl' : 'ltr'} lang={scriptOf(field) === 'arabic' ? 'ar' : 'en'}>{values[field]}</bdi>}
                        {firm.placeholders.includes(field) && <StatusBadge tone="warning">{t('firm.standIn')}</StatusBadge>}
                      </span>
                    ),
                  }))}
                />
              </Widget>
            ))}
            <Widget title={t('firm.logo')} description={t('firm.logoHint')}>
              {/* The printed logo has dark lettering, so it always sits on white. */}
              <div className="px-4 pb-4"><img src="/logo-print.webp" alt={firm.name.en} width={176} height={112} className="rounded-md border bg-white p-2" /></div>
            </Widget>
          </div>
        )
      }}
    </QueryView>
  )
}
