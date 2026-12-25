import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Money } from '@/components/common/money'
import { EmptyState, QueryView } from '@/components/common/states'
import { RowsSkeleton, Widget } from '@/components/common/widget'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useFormat } from '@/lib/use-format'
import { cn } from '@/lib/utils'
import { useAging } from '../hooks'
import { AGING_BUCKETS } from '../types'

export function AgingTab() {
  const { t } = useTranslation('billing')
  const format = useFormat()
  const query = useAging()
  const amount = (value: string) => (value === '0.00' ? <span className="text-muted-foreground">—</span> : <Money value={value} />)
  return (
    <Widget title={t('aging.title')} description={query.data && t('aging.description', { date: format.date(query.data.as_of) })}>
      <QueryView
        query={query}
        skeleton={<RowsSkeleton />}
        isEmpty={(report) => report.rows.length === 0}
        empty={<EmptyState title={t('aging.empty')} className="py-12" />}
      >
        {(report) => (
          <Table className="cards-on-mobile" aria-label={t('aging.title')}>
            <TableHeader>
              <TableRow>
                <TableHead scope="col" className="ps-4">{t('fields.client')}</TableHead>
                {AGING_BUCKETS.map((bucket) => <TableHead key={bucket} scope="col" className="text-end">{t(`aging.bucket.${bucket}`)}</TableHead>)}
                <TableHead scope="col" className="pe-4 text-end">{t('aging.total')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {report.rows.map((row) => (
                <TableRow key={row.client.id}>
                  <TableCell className="ps-4 whitespace-normal">
                    <Link to={`/billing?tab=invoices&client=${row.client.id}&status=unpaid`} className="font-medium underline-offset-4 hover:underline">{format.text(row.client.name)}</Link>
                    <span className="block text-muted-foreground">{t('aging.invoices', { count: row.invoices })}</span>
                  </TableCell>
                  {AGING_BUCKETS.map((bucket) => (
                    <TableCell key={bucket} data-label={t(`aging.bucket.${bucket}`)} className={cn('text-end', bucket === 'd90_plus' && row.amounts[bucket] !== '0.00' && 'text-destructive')}>{amount(row.amounts[bucket])}</TableCell>
                  ))}
                  <TableCell data-label={t('aging.total')} className="pe-4 text-end font-medium"><Money value={row.total} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter className="max-md:block max-md:py-3 max-md:*:block">
              <TableRow className="max-md:*:flex max-md:*:justify-between max-md:*:px-4 max-md:*:py-1 max-md:*:before:content-[attr(data-label)]">
                <TableHead scope="row" className="ps-4">{t('aging.total')}</TableHead>
                {AGING_BUCKETS.map((bucket) => <TableCell key={bucket} data-label={t(`aging.bucket.${bucket}`)} className="text-end">{amount(report.totals[bucket])}</TableCell>)}
                <TableCell data-label={t('aging.total')} className="pe-4 text-end"><Money value={report.total} /></TableCell>
              </TableRow>
            </TableFooter>
          </Table>
        )}
      </QueryView>
    </Widget>
  )
}
