import { useTranslation } from 'react-i18next'
import { EmptyState, QueryView } from '@/components/common/states'
import { RowsSkeleton, Widget } from '@/components/common/widget'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useFormat } from '@/lib/use-format'
import { useOverdueInvoices } from '../hooks'

export function OverdueWidget() {
  const { t } = useTranslation('dashboard')
  const format = useFormat()
  return (
    <Widget title={t('overdue.title')} description={t('overdue.description')}>
      <QueryView
        query={useOverdueInvoices()}
        skeleton={<RowsSkeleton />}
        isEmpty={(rows) => rows.length === 0}
        empty={<EmptyState title={t('overdue.empty')} />}
      >
        {(rows) => (
          <Table className="cards-on-mobile">
            <TableHeader>
              <TableRow>
                <TableHead className="ps-4">{t('overdue.client')}</TableHead>
                <TableHead>{t('overdue.due')}</TableHead>
                <TableHead>{t('overdue.late')}</TableHead>
                <TableHead className="pe-4 text-end">{t('overdue.balance')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((invoice) => (
                <TableRow key={invoice.id}>
                  <TableCell className="min-w-48 ps-4 whitespace-normal">
                    <span className="block font-medium">{format.text(invoice.client)}</span>
                    <bdi className="text-muted-foreground">{invoice.id}</bdi>
                  </TableCell>
                  <TableCell data-label={t('overdue.due')}>{format.date(invoice.due_on)}</TableCell>
                  <TableCell data-label={t('overdue.late')} className="text-destructive">{t('days', { count: invoice.days_overdue })}</TableCell>
                  <TableCell data-label={t('overdue.balance')} className="pe-4 text-end tabular-nums">{format.money(invoice.balance)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </QueryView>
    </Widget>
  )
}
