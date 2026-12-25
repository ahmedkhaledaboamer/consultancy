import { useSearchParams } from 'react-router'
import { presetRange, type Range } from './range'
import { REPORTS, type ReportName } from './types'

/** The report and the period in the address. This year up to today when nothing is chosen. */
export function useReportChoice() {
  const [params, setParams] = useSearchParams()
  const year = presetRange('year')
  const range: Range = { from: params.get('from') || year.from, to: params.get('to') || year.to }
  const name = REPORTS.find((report) => report === params.get('report')) ?? 'trial-balance'
  const change = (next: Partial<Range & { report: ReportName }>) =>
    setParams((current) => {
      // Only these keys: a range object may carry nothing else into the address.
      for (const key of ['report', 'from', 'to'] as const) if (next[key]) current.set(key, next[key])
      return current
    }, { replace: true })
  return { name, range, change }
}
