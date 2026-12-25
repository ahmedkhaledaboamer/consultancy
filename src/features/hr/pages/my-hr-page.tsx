import { PlusIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Money } from '@/components/common/money'
import { PageHeader } from '@/components/common/page-header'
import { EmptyState, QueryView } from '@/components/common/states'
import { RowsSkeleton, Widget } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { useFormat } from '@/lib/use-format'
import { LeaveBalances, LeaveDialog, LeaveHistory } from '../components/leave-parts'
import { useMyLeave, useMyPayslips } from '../hooks'

/** What every employee sees about themselves. */
export function MyHrPage() {
  const { t } = useTranslation('hr')
  const [asking, setAsking] = useState(false)
  const leave = useMyLeave()
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <PageHeader
        title={t('me.title')}
        description={t('me.description')}
        actions={leave.data?.registered && <Button onClick={() => setAsking(true)}><PlusIcon />{t('leave.request')}</Button>}
      />
      <QueryView query={leave} skeleton={<RowsSkeleton />} isEmpty={(data) => !data.registered} empty={<EmptyState title={t('me.notRegistered')} className="rounded-lg border bg-card py-12" />}>
        {(data) => (
          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-2 lg:gap-6">
            <LeaveBalances leave={data} />
            <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
              <LeaveHistory requests={data.requests} />
              <Payslips />
            </div>
          </div>
        )}
      </QueryView>
      {asking && <LeaveDialog mode="self" onClose={() => setAsking(false)} />}
    </div>
  )
}

function Payslips() {
  const { t } = useTranslation('hr')
  const format = useFormat()
  return (
    <Widget title={t('me.payslips')}>
      <QueryView query={useMyPayslips()} skeleton={<RowsSkeleton />} isEmpty={(slips) => slips.length === 0} empty={<p className="px-4 pb-4 text-sm text-muted-foreground">{t('me.noPayslips')}</p>}>
        {(slips) => (
          <ul className="divide-y border-t text-sm">
            {slips.map((slip) => (
              <li key={slip.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2.5">
                <span>
                  <Link to={`/my-hr/payslips/${slip.id}`} aria-label={t('me.openPayslip', { month: format.month(slip.month, 'long') })} className="font-medium text-primary underline-offset-4 hover:underline">{format.month(slip.month, 'long')}</Link>
                  <span className="block text-muted-foreground">{slip.paid_on ? t('me.paid', { date: format.date(slip.paid_on) }) : t('me.notPaid')}</span>
                </span>
                <Money value={slip.net} />
              </li>
            ))}
          </ul>
        )}
      </QueryView>
    </Widget>
  )
}
