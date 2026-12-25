import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { FileTextIcon } from 'lucide-react'
import { QueryView } from '@/components/common/states'
import { Money } from '@/components/common/money'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useClientBalance } from '../hooks'
import type { FundBalance } from '../types'
import { FundsBox, FundsNotice } from './funds-parts'
import { MovementsPanel } from './movements-panel'

/** The client funds tab of a matter. */
export function MatterFunds({ clientId, matterId }: { clientId: string; matterId: string }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <FundsNotice />
      <QueryView query={useClientBalance(clientId)} skeleton={<Skeleton className="h-20" />}>
        {(balance) => <MatterBalance row={balance.matters.find((row) => row.matter.id === matterId)} statement={`/client-funds/statement?client=${clientId}&matter=${matterId}`} />}
      </QueryView>
      <MovementsPanel clientId={clientId} matterId={matterId} />
    </div>
  )
}

export function BalanceFigures({ balance }: { balance: Pick<FundBalance, 'balance' | 'pending_out' | 'available'> }) {
  const { t } = useTranslation('funds')
  return (
    <dl className="flex flex-wrap gap-x-10 gap-y-3">
      {([['balance', balance.balance], ['pendingOut', balance.pending_out], ['available', balance.available]] as const).map(([key, value]) => (
        <div key={key}>
          <dt className="text-sm text-muted-foreground">{t(`fields.${key}`)}</dt>
          <dd className="text-lg font-semibold"><Money value={value} /></dd>
        </div>
      ))}
    </dl>
  )
}

function MatterBalance({ row, statement }: { row?: FundBalance['matters'][number]; statement: string }) {
  const { t } = useTranslation('funds')
  return (
    <FundsBox label={t('matterTab.title')} className="flex flex-wrap items-center justify-between gap-4 p-4">
      {row ? <BalanceFigures balance={row} /> : <p className="text-sm text-muted-foreground">{t('matterTab.none')}</p>}
      {row && <Button asChild variant="outline"><Link to={statement}><FileTextIcon />{t('ledger.statement')}</Link></Button>}
    </FundsBox>
  )
}
