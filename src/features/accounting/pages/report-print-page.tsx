import { useTranslation } from 'react-i18next'
import { Bilingual, PrintField, PrintSheet } from '@/components/common/print-sheet'
import { PageLoader, QueryView } from '@/components/common/states'
import { SheetFooter, SheetHeader } from '@/features/billing/components/print-parts'
import { useBoth } from '@/lib/use-both'
import { useFormat } from '@/lib/use-format'
import { RangeFields } from '../components/range-fields'
import { ReportBody } from '../components/report-body'
import { ReportSelect } from '../components/reports-panel'
import { useReport } from '../hooks'
import { useReportChoice } from '../use-report-choice'

export function ReportPrintPage() {
  const { t } = useTranslation('accounting')
  const both = useBoth('accounting')
  const billing = useBoth('billing')
  const format = useFormat()
  const { name, range, change } = useReportChoice()
  const query = useReport(name, range)
  return (
    <PrintSheet
      title={t(`reports.name.${name}`)}
      back={`/accounting?${new URLSearchParams({ tab: 'reports', report: name, ...range }).toString()}`}
      tools={
        <div className="flex flex-wrap items-center gap-2">
          <ReportSelect value={name} onChange={(report) => change({ report })} />
          <RangeFields range={range} onChange={change} />
        </div>
      }
    >
      <QueryView page query={query} skeleton={<PageLoader />}>
        {(data) => (
          <>
            <SheetHeader firm={data.firm} title={both(`reports.name.${name}`)}>
              {name === 'balance-sheet'
                ? <PrintField label={both('reports.asOf')}>{format.date(data.to)}</PrintField>
                : <PrintField label={both('reports.period')}>{format.date(data.from)} – {format.date(data.to)}</PrintField>}
              <PrintField label={both('reports.prepared')}>{format.date(data.prepared_at)}</PrintField>
            </SheetHeader>
            <p className="print-muted py-3"><Bilingual text={billing('print.allAmounts')} /></p>
            <ReportBody paper name={name} data={data} />
            <SheetFooter firm={data.firm} />
          </>
        )}
      </QueryView>
    </PrintSheet>
  )
}
