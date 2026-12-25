import { BanknoteIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { DateText, Reference } from '@/components/common/date-text'
import { DetailsList, type Detail } from '@/components/common/details-list'
import { MatterName } from '@/components/common/matter-link'
import { StatusBadge } from '@/components/common/status-badge'
import { Button } from '@/components/ui/button'
import { useCan } from '@/features/auth/hooks'
import { useFormat } from '@/lib/use-format'
import type { FeeAgreementRow, FeeTotals } from '../types'
import { AttachedFileName } from './attached-file-name'
import { PaymentDialog } from './payment-dialog'

/** Whether an amount from the API is above zero. */
const isOwed = (amount: string) => /[1-9]/.test(amount) && !amount.startsWith('-')

export function FeeFigures({ totals }: { totals: FeeTotals }) {
  const { t } = useTranslation('advocates')
  const format = useFormat()
  return (
    <dl className="grid gap-x-6 gap-y-3 px-4 pb-4 text-sm sm:grid-cols-3">
      {(['agreed', 'paid', 'outstanding'] as const).map((key) => (
        <div key={key}>
          <dt className="text-muted-foreground">{t(`fees.${key}`)}</dt>
          <dd className="text-base font-semibold tabular-nums"><bdi dir="ltr">{format.money(totals[key])}</bdi></dd>
        </div>
      ))}
    </dl>
  )
}

/** Fee agreements with their terms, their payments or both. */
export function AgreementList({ agreements, terms = false, fees = false }: { agreements: FeeAgreementRow[]; terms?: boolean; fees?: boolean }) {
  return (
    <ul className="divide-y border-t">
      {agreements.map((agreement) => (
        <li key={agreement.id} className="grid gap-3 pt-4">
          <AgreementHeading agreement={agreement} fees={fees} />
          {terms && <Terms agreement={agreement} />}
          {fees && <Fees agreement={agreement} />}
        </li>
      ))}
    </ul>
  )
}

function AgreementHeading({ agreement, fees }: { agreement: FeeAgreementRow; fees: boolean }) {
  const { t } = useTranslation(['advocates', 'cases'])
  const can = useCan()
  const [paying, setPaying] = useState(false)
  const row = agreement.case
  const number = row && (row.case_number ? <Reference value={row.case_number} /> : t('cases:noNumber'))
  const owed = isOwed(agreement.totals.outstanding)
  return (
    <div className="flex flex-wrap items-start justify-between gap-2 px-4">
      <div className="min-w-0 text-sm">
        <h3 className="font-medium"><MatterName matter={agreement.matter} /></h3>
        {row && (
          <p className="text-muted-foreground">
            {can('cases.view') ? <Link to={`/cases/${row.id}`} className="underline underline-offset-4 hover:text-foreground">{number}</Link> : number}
          </p>
        )}
      </div>
      {fees && !owed && <StatusBadge tone="success">{t('fees.settled')}</StatusBadge>}
      {fees && owed && can('advocates.pay') && (
        <Button variant="outline" onClick={() => setPaying(true)}>
          <BanknoteIcon />
          {t('fees.pay')}
        </Button>
      )}
      {paying && <PaymentDialog agreement={agreement} onClose={() => setPaying(false)} />}
    </div>
  )
}

function Terms({ agreement }: { agreement: FeeAgreementRow }) {
  const { t } = useTranslation(['advocates', 'cases'])
  const format = useFormat()
  const items: Detail[] = [
    { label: t('agreement.basis'), value: t(`basis.${agreement.basis}`) },
    { label: t('agreement.signedOn'), value: <DateText value={agreement.signed_on} /> },
  ]
  if (agreement.basis === 'fixed' && agreement.rate) items.push({ label: t('agreement.amount'), value: format.money(agreement.rate), ltr: true })
  if (agreement.basis === 'per_hearing' && agreement.rate) {
    items.push({
      label: t('agreement.perHearing'),
      value: t('agreement.hearings', { count: agreement.hearings_charged ?? 0, rate: `\u2066${format.money(agreement.rate)}\u2069` }),
    })
  }
  if (agreement.document) items.push({ label: t('agreement.document'), value: <AttachedFileName file={agreement.document} /> })
  if (agreement.basis === 'per_stage') {
    items.push({
      label: t('agreement.stages'),
      wide: true,
      value: (
        <ul className="grid gap-1">
          {agreement.stages.map((stage) => (
            <li key={stage.level} className="flex max-w-xs justify-between gap-4">
              <span>{t(`cases:level.${stage.level as 'appeal'}`)}</span>
              <bdi dir="ltr" className="tabular-nums">{format.money(stage.amount)}</bdi>
            </li>
          ))}
        </ul>
      ),
    })
  }
  return <DetailsList items={items} />
}

function Fees({ agreement }: { agreement: FeeAgreementRow }) {
  const { t } = useTranslation('advocates')
  const format = useFormat()
  return (
    <div>
      <FeeFigures totals={agreement.totals} />
      <h4 className="px-4 text-sm font-medium">{t('fees.payments')}</h4>
      {agreement.payments.length === 0 ? (
        <p className="px-4 pt-1 pb-4 text-sm text-muted-foreground">{t('fees.noPayments')}</p>
      ) : (
        <ul className="mx-4 mt-2 mb-4 divide-y rounded-lg border text-sm">
          {agreement.payments.map((payment) => (
            <li key={payment.id} className="flex flex-wrap items-baseline justify-between gap-x-4 px-3 py-2">
              <p>
                <bdi dir="ltr" className="font-medium tabular-nums">{format.money(payment.amount)}</bdi>{' '}
                <span className="text-muted-foreground">{t(`method.${payment.method}`)}</span>
              </p>
              <p className="text-muted-foreground">
                <DateText value={payment.paid_on} /> · <Reference value={payment.reference} />
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
