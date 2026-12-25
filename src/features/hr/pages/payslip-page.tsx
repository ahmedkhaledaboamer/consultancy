import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { Ref } from '@/components/common/money'
import { Bilingual, PrintField, PrintSheet } from '@/components/common/print-sheet'
import { PageLoader, QueryView } from '@/components/common/states'
import { Plain, SheetFooter, SheetHeader } from '@/features/billing/components/print-parts'
import { formatMonth } from '@/lib/format'
import type { LocalizedText } from '@/lib/types'
import { useBoth } from '@/lib/use-both'
import { useFormat } from '@/lib/use-format'
import { usePayslip } from '../hooks'
import type { Payslip } from '../types'

/** One's own payslip. */
export function MyPayslipPage() {
  const id = useParams().id!
  return <PayslipSheet id={id} back="/my-hr" />
}

/** The payslip of an employee, for people who see salaries. */
export function PayslipPage() {
  const { id, employee } = useParams()
  return <PayslipSheet id={id!} employee={employee} back={`/hr/payroll/${id}`} />
}

function PayslipSheet({ id, employee, back }: { id: string; employee?: string; back: string }) {
  const { t } = useTranslation('hr')
  return (
    <PrintSheet title={t('payslip.title')} back={back}>
      <QueryView page query={usePayslip(id, employee)} skeleton={<PageLoader />}>{(slip) => <Sheet slip={slip} />}</QueryView>
    </PrintSheet>
  )
}

function Sheet({ slip }: { slip: Payslip }) {
  const both = useBoth('hr')
  const format = useFormat()
  const rows: { label: LocalizedText; note?: string; value: string }[] = [
    ...(['basic', 'housing', 'transport', 'other'] as const).map((key) => ({ label: both(`salary.${key}`), value: slip[key] })),
    { label: both('payslip.addition'), note: slip.addition_note, value: slip.addition },
  ].filter((row) => row.value !== '0.00')
  // The month is a name, so each language gets its own.
  const month: LocalizedText = { en: formatMonth(slip.month, 'en', 'long'), ar: formatMonth(slip.month, 'ar', 'long') }
  return (
    <>
      <SheetHeader firm={slip.firm} title={both('payslip.title')}>
        <PrintField label={both('payslip.month')}><Bilingual text={month} /></PrintField>
        <PrintField label={both('payslip.paidOn')}>{slip.paid_on ? format.date(slip.paid_on) : <Bilingual text={both('payslip.notPaid')} />}</PrintField>
      </SheetHeader>
      <dl className="grid gap-1.5 py-5">
        <PrintField label={both('payslip.employee')}><Bilingual text={slip.employee.name} /></PrintField>
        <PrintField label={both('fields.jobTitle')}><Bilingual text={slip.title} /></PrintField>
        <PrintField label={both('payslip.number')}><Ref>{slip.employee.id}</Ref></PrintField>
        <PrintField label={both('payslip.joined')}>{format.date(slip.joined_on)}</PrintField>
      </dl>
      <table className="print-table">
        <thead>
          <tr>
            <th scope="col" className="text-start"><Bilingual text={both('payslip.earning')} stacked /></th>
            <th scope="col" className="text-end"><Bilingual text={both('payslip.amount')} stacked /></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label.en}>
              <td><Bilingual text={row.label} />{row.note && <span className="print-muted"> · <bdi>{row.note}</bdi></span>}</td>
              <td className="text-end"><Plain value={row.value} /></td>
            </tr>
          ))}
          <tr className="font-semibold"><td><Bilingual text={both('payslip.gross')} /></td><td className="text-end"><Plain value={slip.gross} /></td></tr>
          {slip.deduction !== '0.00' && (
            <tr>
              <td><Bilingual text={both('payslip.deduction')} /><span className="print-muted"> · <bdi>{slip.deduction_note}</bdi></span></td>
              <td className="text-end"><bdi dir="ltr">−<Plain value={slip.deduction} /></bdi></td>
            </tr>
          )}
        </tbody>
      </table>
      <dl className="grid gap-1.5 pt-5"><PrintField total label={both('payslip.net')}><Plain value={slip.net} /></PrintField></dl>
      <p className="print-muted pt-4"><Bilingual text={both('payslip.note')} stacked /></p>
      <SheetFooter firm={slip.firm} />
    </>
  )
}
