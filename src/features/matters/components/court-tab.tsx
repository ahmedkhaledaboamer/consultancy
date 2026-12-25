import { PlusIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { EmptyState, QueryView } from '@/components/common/states'
import { RowsSkeleton, Widget } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { useCan } from '@/features/auth/hooks'
import { CaseList } from '@/features/cases/components/case-list'
import { useCases } from '@/features/cases/hooks'
import { DeadlineList } from '@/features/deadlines/components/deadline-list'
import { useDeadlineList } from '@/features/deadlines/hooks'
import { HearingList } from '@/features/hearings/components/hearing-list'
import { useHearingList } from '@/features/hearings/hooks'
import type { Matter } from '../types'

/** The court side of a matter: its cases, their hearings and their deadlines. */
export function CourtTab({ matter }: { matter: Matter }) {
  const { t } = useTranslation(['cases', 'hearings', 'deadlines'])
  const can = useCan()
  const open = matter.status === 'active' || matter.status === 'on_hold'
  return (
    <div className="grid gap-4">
      <Widget
        title={t('matter.cases')}
        action={can('cases.manage') && open && (
          <Button asChild variant="outline">
            <Link to={`/cases/new?matter=${matter.id}`}><PlusIcon />{t('new')}</Link>
          </Button>
        )}
      >
        <QueryView
          query={useCases({ matter: matter.id, per_page: 100 })}
          skeleton={<RowsSkeleton />}
          isEmpty={(result) => result.data.length === 0}
          empty={<EmptyState title={t(matter.details.case_number ? 'matter.noCasesAssigned' : 'matter.noCases')} />}
        >
          {(result) => <CaseList cases={result.data} />}
        </QueryView>
      </Widget>
      <Widget title={t('matter.hearings')} description={t('hearings:description')}>
        <QueryView
          query={useHearingList({ matter: matter.id })}
          skeleton={<RowsSkeleton />}
          isEmpty={(rows) => rows.length === 0}
          empty={<EmptyState title={t('hearings:list.empty')} />}
        >
          {(rows) => <HearingList hearings={rows.toReversed()} />}
        </QueryView>
      </Widget>
      <Widget title={t('matter.deadlines')} description={t('deadlines:description')}>
        <QueryView
          query={useDeadlineList({ matter: matter.id, per_page: 100 })}
          skeleton={<RowsSkeleton />}
          isEmpty={(result) => result.data.length === 0}
          empty={<EmptyState title={t('deadlines:list.empty')} />}
        >
          {(result) => <DeadlineList deadlines={result.data} />}
        </QueryView>
      </Widget>
    </div>
  )
}
