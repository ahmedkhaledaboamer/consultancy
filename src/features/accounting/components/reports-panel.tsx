import { PrinterIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { PageLoader, QueryView } from '@/components/common/states'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import { useFormat } from '@/lib/use-format'
import { useReport } from '../hooks'
import { REPORTS, type ReportName } from '../types'
import { useReportChoice } from '../use-report-choice'
import { RangeFields } from './range-fields'
import { ReportBody } from './report-body'

/** Every figure comes from the API. The address keeps the report and its dates. */
export function ReportsPanel() {
  const { t } = useTranslation('accounting')
  const format = useFormat()
  const { name, range, change } = useReportChoice()
  const query = useReport(name, range)
  const print = new URLSearchParams({ report: name, ...range }).toString()
  return (
    <section aria-label={t('tabs.reports')} className="min-w-0 overflow-hidden rounded-lg border bg-card">
      <div className="flex flex-wrap items-center gap-2 border-b p-3">
        <ReportSelect value={name} onChange={(report) => change({ report })} />
        <RangeFields range={range} onChange={change} />
        <Button asChild variant="outline" className="ms-auto"><Link to={`/accounting/reports/print?${print}`}><PrinterIcon />{t('reports.print')}</Link></Button>
      </div>
      <QueryView query={query} skeleton={<PageLoader />}>
        {(data) => (
          <>
            <div className="border-b px-4 py-3">
              <h2 className="font-semibold">{t(`reports.name.${name}`)}</h2>
              <p className="text-sm text-muted-foreground">{format.date(data.from)} – {format.date(data.to)}</p>
            </div>
            <ReportBody name={name} data={data} />
          </>
        )}
      </QueryView>
    </section>
  )
}

export function ReportSelect({ value, onChange }: { value: ReportName; onChange: (name: ReportName) => void }) {
  const { t } = useTranslation('accounting')
  return (
    <NativeSelect aria-label={t('reports.label')} value={value} onChange={(event) => onChange(event.target.value as ReportName)}>
      {REPORTS.map((report) => <option key={report} value={report}>{t(`reports.name.${report}`)}</option>)}
    </NativeSelect>
  )
}
