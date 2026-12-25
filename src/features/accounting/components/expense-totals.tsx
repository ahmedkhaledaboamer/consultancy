import { useFormContext, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Money, Ref } from '@/components/common/money'
import { useDebounced } from '@/lib/use-debounced'
import { useFormat } from '@/lib/use-format'
import { money } from '@/lib/validation'
import { useExpensePreview } from '../hooks'

type Amounts = { date: string; net: string; tax_category: string; vat: string }

/** VAT and total as the API works them out, for the rate in force on the date. `date` is the field that holds it. */
export function ExpenseTotals({ date: dateField }: { date: 'date' | 'issued_on' }) {
  const { t } = useTranslation('accounting')
  const format = useFormat()
  const { control } = useFormContext<Record<string, string | undefined>>()
  const [date = '', net = '', tax_category = '', vat = ''] = useWatch({ control, name: [dateField, 'net', 'tax_category', 'vat'] })
  const settled = JSON.parse(useDebounced(JSON.stringify({ date, net: net.trim(), tax_category, vat: vat.trim() }), 300)) as Amounts
  const ready = settled.date !== '' && settled.tax_category !== '' && money.safeParse(settled.net).success
  const { data } = useExpensePreview(settled, ready)
  return (
    <div role="status" className="rounded-lg border bg-muted/50 p-3 text-sm">
      {ready && data ? (
        <dl className="grid gap-1.5">
          <div className="flex justify-between gap-4"><dt className="text-muted-foreground">{t('expenses.vat')} <Ref>{format.number(data.tax_rate)}%</Ref></dt><dd><Money value={data.vat} /></dd></div>
          <div className="flex justify-between gap-4 font-medium"><dt>{t('expenses.total')}</dt><dd><Money value={data.total} /></dd></div>
        </dl>
      ) : <p className="text-muted-foreground">{t('expenses.pendingTotals')}</p>}
      <p className="mt-2 text-xs text-muted-foreground">{t('expenses.vatHint')}</p>
    </div>
  )
}
