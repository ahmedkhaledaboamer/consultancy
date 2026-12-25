import { useTranslation } from 'react-i18next'
import { MatterName } from '@/components/common/matter-link'
import { EmptyState, QueryView } from '@/components/common/states'
import { RowsSkeleton, Widget } from '@/components/common/widget'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useFormat } from '@/lib/use-format'
import { useUnbilledTime } from '../hooks'

export function UnbilledWidget() {
  const { t } = useTranslation('dashboard')
  const format = useFormat()
  return (
    <Widget title={t('unbilled.title')} description={t('unbilled.description')}>
      <QueryView
        query={useUnbilledTime()}
        skeleton={<RowsSkeleton />}
        isEmpty={(rows) => rows.length === 0}
        empty={<EmptyState title={t('unbilled.empty')} />}
      >
        {(rows) => (
          <Table className="cards-on-mobile">
            <TableHeader>
              <TableRow>
                <TableHead className="ps-4">{t('unbilled.matter')}</TableHead>
                <TableHead className="text-end">{t('unbilled.hours')}</TableHead>
                <TableHead className="pe-4 text-end">{t('unbilled.amount')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row, index) => (
                <TableRow key={row.matter.id ?? `confidential-${index}`}>
                  <TableCell className="min-w-48 ps-4 whitespace-normal">
                    <span className="block font-medium"><MatterName matter={row.matter} /></span>
                    <span className="text-muted-foreground">{row.client && format.text(row.client)}</span>
                  </TableCell>
                  <TableCell data-label={t('unbilled.hours')} className="text-end tabular-nums">{format.number(row.hours)}</TableCell>
                  <TableCell data-label={t('unbilled.amount')} className="pe-4 text-end tabular-nums">{format.money(row.amount)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </QueryView>
    </Widget>
  )
}
