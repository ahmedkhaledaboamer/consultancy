import { LockIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Ref } from '@/components/common/money'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useFormat } from '@/lib/use-format'
import type { InvoiceLine } from '../types'

/** The currency is stated once above the table, so the columns stay narrow. */
function Amount({ value }: { value: string }) {
  const format = useFormat()
  return <bdi dir="ltr" className="whitespace-nowrap tabular-nums">{format.amount(value)}</bdi>
}

export function LinesTable({ lines }: { lines: InvoiceLine[] }) {
  const { t } = useTranslation('billing')
  const format = useFormat()
  return (
    <>
      <p className="px-4 pb-2 text-sm text-muted-foreground">{t('lines.inAed')}</p>
      <Table className="cards-on-mobile" aria-label={t('lines.title')}>
        <TableHeader>
          <TableRow>
            <TableHead className="ps-4">{t('lines.description')}</TableHead>
            <TableHead className="text-end">{t('lines.quantity')}</TableHead>
            <TableHead className="text-end">{t('lines.price')}</TableHead>
            <TableHead className="text-end">{t('lines.discountType')}</TableHead>
            <TableHead className="text-end">{t('lines.net')}</TableHead>
            <TableHead className="text-end">{t('lines.vat')}</TableHead>
            <TableHead className="pe-4 text-end">{t('lines.total')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {lines.map((line) => (
            <TableRow key={line.id}>
              <TableCell className="min-w-36 ps-4 whitespace-normal">
                {line.description
                  ? <bdi>{format.text(line.description)}</bdi>
                  : <span className="inline-flex items-center gap-1 text-muted-foreground"><LockIcon aria-hidden className="size-3.5" />{t('invoice.hidden')}</span>}
                {line.kind !== 'other' && <span className="block text-muted-foreground">{t(`lines.kind.${line.kind}`)}</span>}
              </TableCell>
              <TableCell data-label={t('lines.quantity')} className="text-end"><Ref>{line.quantity}</Ref></TableCell>
              <TableCell data-label={t('lines.price')} className="text-end"><Amount value={line.unit_price} /></TableCell>
              <TableCell data-label={t('lines.discountType')} className="text-end">{line.discount === '0.00' ? '—' : <Amount value={line.discount} />}</TableCell>
              <TableCell data-label={t('lines.net')} className="text-end"><Amount value={line.net} /></TableCell>
              <TableCell data-label={t('lines.vat')} className="text-end">
                <span><Amount value={line.vat} /> <span className="text-muted-foreground lg:block"><Ref>({format.number(line.tax_rate)}%)</Ref></span></span>
              </TableCell>
              <TableCell data-label={t('lines.total')} className="pe-4 text-end font-medium"><Amount value={line.total} /></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </>
  )
}
