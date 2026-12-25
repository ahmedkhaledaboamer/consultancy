import { ExpensesPanel } from './expenses-panel'
import { InvoicesPanel } from './invoices-panel'
import { BillingSummaryTiles } from './summary-tiles'

/** The billing tab of a matter. */
export function MatterBilling({ clientId, matterId }: { clientId: string; matterId: string }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <BillingSummaryTiles matterId={matterId} />
      <InvoicesPanel clientId={clientId} matterId={matterId} />
      <ExpensesPanel matterId={matterId} />
    </div>
  )
}
