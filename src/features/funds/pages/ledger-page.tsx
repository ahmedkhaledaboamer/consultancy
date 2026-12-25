import { FileTextIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { Ref } from '@/components/common/money'
import { QueryView } from '@/components/common/states'
import { RowsSkeleton } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { useFormat } from '@/lib/use-format'
import { MatterBalances } from '../components/balances-panel'
import { FundsBox, FundsNotice } from '../components/funds-parts'
import { BalanceFigures } from '../components/matter-funds'
import { MovementsPanel } from '../components/movements-panel'
import { useClientBalance } from '../hooks'
import type { FundBalance } from '../types'

export function LedgerPage() {
  const id = useParams().client!
  return <QueryView page query={useClientBalance(id)} skeleton={<RowsSkeleton />}>{(balance) => <Ledger balance={balance} />}</QueryView>
}

function Ledger({ balance }: { balance: FundBalance }) {
  const { t } = useTranslation('funds')
  const format = useFormat()
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground"><Link to="/client-funds" className="underline underline-offset-4">{t('title')}</Link> · <Ref>{balance.id}</Ref></p>
          <h1 className="text-2xl font-semibold text-balance">{format.text(balance.client.name)}</h1>
        </div>
        {balance.matters.length > 0 && (
          <Button asChild variant="outline"><Link to={`/client-funds/statement?client=${balance.id}`}><FileTextIcon />{t('ledger.statement')}</Link></Button>
        )}
      </header>
      <FundsNotice />
      <FundsBox label={t('fields.balance')} className="grid gap-4 p-4">
        <BalanceFigures balance={balance} />
        {balance.matters.length > 0
          ? <div className="grid gap-2 border-t pt-3"><h2 className="text-sm font-medium">{t('list.matters')}</h2><MatterBalances balance={balance} /></div>
          : <p className="text-sm text-muted-foreground">{t('ledger.none')}</p>}
      </FundsBox>
      <MovementsPanel clientId={balance.id} />
    </div>
  )
}
