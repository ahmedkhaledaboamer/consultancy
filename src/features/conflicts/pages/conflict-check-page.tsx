import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { MatterLink } from '@/components/common/matter-link'
import { PageHeader } from '@/components/common/page-header'
import { QueryView } from '@/components/common/states'
import { RowsSkeleton } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { useFormat } from '@/lib/use-format'
import { CheckView } from '../components/check-view'
import { useConflictCheck } from '../hooks'

export function ConflictCheckPage() {
  const { t } = useTranslation('conflicts')
  const format = useFormat()
  const id = useParams().id!
  return (
    <QueryView page query={useConflictCheck(id)} skeleton={<RowsSkeleton />}>
      {(check) => (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
          <PageHeader
            title={t('check', { id: `\u2066${check.id}\u2069` })}
            description={t('ranBy', { name: format.text(check.created_by.name), date: format.dateTimeFull(check.created_at) })}
            actions={
              <Button asChild variant="outline">
                <Link to="/conflicts">{t('all')}</Link>
              </Button>
            }
          />
          {check.matter && (
            <p className="text-sm">
              {t('forMatter')} <MatterLink matter={check.matter} />
            </p>
          )}
          <CheckView check={check} />
        </div>
      )}
    </QueryView>
  )
}
