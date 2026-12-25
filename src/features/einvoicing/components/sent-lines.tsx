import { useTranslation } from 'react-i18next'
import { Ref } from '@/components/common/money'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useFormat } from '@/lib/use-format'
import type { EInvoiceLine } from '../types'

/** The lines as the provider and the tax authority see them. */
export function SentLines({ lines }: { lines: EInvoiceLine[] }) {
  const { t } = useTranslation(['einvoicing', 'billing'])
  const format = useFormat()
  const amount = (value: string) => <bdi dir="ltr" className="whitespace-nowrap tabular-nums">{format.amount(value)}</bdi>
  return (
    <>
      <p className="px-4 pb-2 text-sm text-muted-foreground">{t('billing:lines.inAed')}</p>
      <Table className="cards-on-mobile" aria-label={t('lines.title')}>
        <TableHeader>
          <TableRow>
            <TableHead className="ps-4">{t('lines.item')}</TableHead>
            <TableHead className="text-end">{t('lines.quantity')}</TableHead>
            <TableHead className="text-end">{t('lines.price')}</TableHead>
            <TableHead className="text-end">{t('lines.discount')}</TableHead>
            <TableHead className="text-end">{t('lines.net')}</TableHead>
            <TableHead className="text-end">{t('lines.vat')}</TableHead>
            <TableHead className="pe-4 text-end">{t('lines.total')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {lines.map((line) => (
            <TableRow key={line.id}>
              <TableCell className="min-w-36 ps-4 whitespace-normal">
                {format.text(line.item)}
                <span className="block text-muted-foreground">{format.text(line.description)}</span>
              </TableCell>
              <TableCell data-label={t('lines.quantity')} className="text-end"><span><Ref>{line.quantity}</Ref>{line.unit === 'hour' && <span className="text-muted-foreground"> {t('lines.hours')}</span>}</span></TableCell>
              <TableCell data-label={t('lines.price')} className="text-end">{amount(line.unit_price)}</TableCell>
              <TableCell data-label={t('lines.discount')} className="text-end">{line.discount === '0.00' ? '—' : amount(line.discount)}</TableCell>
              <TableCell data-label={t('lines.net')} className="text-end">{amount(line.net)}</TableCell>
              <TableCell data-label={t('lines.vat')} className="text-end">
                <span>{amount(line.vat)} <span className="text-muted-foreground lg:block"><Ref>({format.number(line.tax_rate)}%)</Ref></span></span>
              </TableCell>
              <TableCell data-label={t('lines.total')} className="pe-4 text-end font-medium">{amount(line.total)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </>
  )
}
