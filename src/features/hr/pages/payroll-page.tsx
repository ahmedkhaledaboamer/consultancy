import { zodResolver } from '@hookform/resolvers/zod'
import { BanknoteIcon, CheckIcon, PencilIcon, ReceiptTextIcon, SendIcon, Undo2Icon } from 'lucide-react'
import { useState } from 'react'
import { FormProvider, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'
import { ActionDialog } from '@/components/common/action-dialog'
import { DetailsList } from '@/components/common/details-list'
import { MoneyField, TextField } from '@/components/common/fields'
import { FormDialog } from '@/components/common/form-dialog'
import { Money, Ref } from '@/components/common/money'
import { Note } from '@/components/common/note'
import { Notice } from '@/components/common/notice'
import { ReasonDialog } from '@/components/common/reason-dialog'
import { QueryView } from '@/components/common/states'
import { RowsSkeleton, Widget } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { dubaiToday } from '@/lib/today'
import { useFormSubmit } from '@/lib/use-form-submit'
import { useFormat } from '@/lib/use-format'
import { message, optionalMoney, requiredDate, requiredText, text } from '@/lib/validation'
import { PayrollStatusBadge } from '../components/hr-badges'
import { useAdjustPayroll, useMovePayroll, usePayroll } from '../hooks'
import type { Payroll, PayrollLine } from '../types'

export function PayrollPage() {
  const id = useParams().id!
  return <QueryView page query={usePayroll(id)} skeleton={<RowsSkeleton />}>{(payroll) => <PayrollView payroll={payroll} />}</QueryView>
}

function PayrollView({ payroll }: { payroll: Payroll }) {
  const { t } = useTranslation('hr')
  const format = useFormat()
  const [step, setStep] = useState<'submit' | 'approve' | 'return' | 'pay'>()
  const [adjusting, setAdjusting] = useState<PayrollLine>()
  const move = useMovePayroll(payroll.id)
  const { can, approved, paid, returned } = payroll
  const month = format.month(payroll.month, 'long')
  const close = () => setStep(undefined)
  const facts = [
    { label: t('fields.month'), value: month },
    { label: t('payroll.employees'), value: format.number(payroll.employees) },
    { label: t('payroll.net'), value: <Money value={payroll.net} /> },
  ]
  const locked = payroll.status === 'approved' || payroll.status === 'paid'
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground"><Link to="/hr?tab=payroll" className="underline underline-offset-4">{t('tabs.payroll')}</Link> · <Ref>{payroll.id}</Ref></p>
          <h1 className="text-2xl font-semibold text-balance">{t('payroll.title', { month })}</h1>
          <p className="mt-1.5"><PayrollStatusBadge status={payroll.status} /></p>
        </div>
        <div className="flex flex-wrap gap-2">
          {can.submit && <Button onClick={() => setStep('submit')}><SendIcon className="rtl:-scale-x-100" />{t('payroll.submit')}</Button>}
          {can.approve && (
            <>
              <Button variant="outline" onClick={() => setStep('return')}><Undo2Icon />{t('payroll.return')}</Button>
              <Button onClick={() => setStep('approve')}><CheckIcon />{t('payroll.approve')}</Button>
            </>
          )}
          {can.pay && <Button onClick={() => setStep('pay')}><BanknoteIcon />{t('payroll.pay')}</Button>}
        </div>
      </header>
      {returned && <Notice tone="warning" title={t('payroll.returnedBy', { name: format.text(returned.by.name) })}><p><bdi>{format.text(returned.reason)}</bdi></p></Notice>}
      {can.blocked && <Notice tone="info" title={format.text(can.blocked)} />}
      <Note tone="locked">{locked ? t('payroll.locked') : payroll.status === 'submitted' ? t('payroll.fixed') : t('payroll.note')}</Note>
      <Widget title={t('payroll.lines')}>
        <div className="border-t">
          <Table aria-label={t('payroll.lines')} className="cards-on-mobile">
            <TableHeader>
              <TableRow>
                <TableHead scope="col" className="ps-4">{t('fields.employee')}</TableHead>
                {(['basic', 'housing', 'transport', 'other'] as const).map((key) => <TableHead key={key} scope="col" className="text-end">{t(`salary.${key}`)}</TableHead>)}
                <TableHead scope="col" className="text-end">{t('payroll.addition')}</TableHead>
                <TableHead scope="col" className="text-end">{t('payroll.deduction')}</TableHead>
                <TableHead scope="col" className="text-end">{t('payroll.net')}</TableHead>
                <TableHead scope="col" className="pe-4"><span className="sr-only">{t('payroll.payslip')}</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {payroll.lines.map((line) => {
                const name = format.text(line.employee.name)
                return (
                  <TableRow key={line.employee.id}>
                    <TableCell data-label={t('fields.employee')} className="ps-4 font-medium whitespace-normal">{name}</TableCell>
                    {(['basic', 'housing', 'transport', 'other'] as const).map((key) => <TableCell key={key} data-label={t(`salary.${key}`)} className="text-end tabular-nums"><bdi dir="ltr">{format.amount(line[key])}</bdi></TableCell>)}
                    <TableCell data-label={t('payroll.addition')} className="text-end tabular-nums"><Adjusted amount={line.addition} note={line.addition_note} /></TableCell>
                    <TableCell data-label={t('payroll.deduction')} className="text-end tabular-nums"><Adjusted amount={line.deduction} note={line.deduction_note} /></TableCell>
                    <TableCell data-label={t('payroll.net')} className="text-end font-medium"><Money value={line.net} /></TableCell>
                    <TableCell data-label="" className="pe-4 text-end">
                      {can.edit && <Button variant="ghost" size="icon-sm" aria-label={t('payroll.adjust', { name })} onClick={() => setAdjusting(line)}><PencilIcon /></Button>}
                      {locked && <Button asChild variant="ghost" size="icon-sm"><Link to={`/hr/payroll/${payroll.id}/payslips/${line.employee.id}`} aria-label={t('payroll.payslipOf', { name })}><ReceiptTextIcon /></Link></Button>}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
          <dl className="flex flex-wrap justify-end gap-x-6 gap-y-1 border-t px-4 py-3 text-sm">
            <div className="flex gap-2"><dt className="text-muted-foreground">{t('payroll.gross')}</dt><dd><Money value={payroll.gross} /></dd></div>
            <div className="flex gap-2"><dt className="text-muted-foreground">{t('payroll.deductions')}</dt><dd><Money value={payroll.deductions} /></dd></div>
            <div className="flex gap-2 font-semibold"><dt>{t('payroll.net')}</dt><dd><Money value={payroll.net} /></dd></div>
          </dl>
        </div>
      </Widget>
      <Widget title={t('payroll.history')}>
        <DetailsList
          items={[
            { label: t('payroll.preparedBy'), value: payroll.prepared_by.map((person) => format.text(person.name)).join(format.isRtl ? '، ' : ', ') },
            ...(payroll.submitted_at ? [{ label: t('payroll.submittedAt'), value: format.dateTimeFull(payroll.submitted_at) }] : []),
            ...(approved ? [{ label: t('payroll.approvedBy'), value: `${format.text(approved.by.name)} · ${format.dateTimeFull(approved.at)}` }] : []),
            ...(paid ? [{ label: t('fields.paidOn'), value: format.date(paid.on) }, { label: t('fields.reference'), value: paid.reference, ltr: true }] : []),
          ]}
        />
      </Widget>
      {(step === 'submit' || step === 'approve') && (
        <ActionDialog
          title={t(`payroll.${step}Title`)}
          description={t(`payroll.${step}Text`)}
          confirm={t(`payroll.${step}`)}
          facts={facts}
          onConfirm={async () => {
            await move.mutateAsync({ action: step })
            toast.success(t(step === 'submit' ? 'payroll.submitted' : 'payroll.approved'))
          }}
          onClose={close}
        />
      )}
      {step === 'return' && (
        <ReasonDialog
          title={t('payroll.returnTitle')}
          description={t('payroll.returnText')}
          submit={t('payroll.return')}
          onSubmit={async (reason) => {
            await move.mutateAsync({ action: 'return', body: { reason } })
            toast.success(t('payroll.returned'))
          }}
          onClose={close}
        />
      )}
      {step === 'pay' && <PayDialog payroll={payroll} onClose={close} />}
      {adjusting && <AdjustDialog payroll={payroll} line={adjusting} onClose={() => setAdjusting(undefined)} />}
    </div>
  )
}

function Adjusted({ amount, note }: { amount: string; note: string }) {
  const format = useFormat()
  if (amount === '0.00') return '—'
  return <span className="grid justify-items-end whitespace-normal"><bdi dir="ltr">{format.amount(amount)}</bdi><bdi className="text-xs text-muted-foreground">{note}</bdi></span>
}

const adjustment = z
  .object({ addition: optionalMoney, addition_note: text, deduction: optionalMoney, deduction_note: text })
  .superRefine((values, context) => {
    for (const key of ['addition', 'deduction'] as const) {
      if (values[key] && !values[`${key}_note`]) context.addIssue({ code: 'custom', path: [`${key}_note`], message: message('required') })
    }
  })
const start = (value: string) => (value === '0.00' ? '' : value)

function AdjustDialog({ payroll, line, onClose }: { payroll: Payroll; line: PayrollLine; onClose: () => void }) {
  const { t } = useTranslation('hr')
  const format = useFormat()
  const save = useAdjustPayroll(payroll.id, line.employee.id)
  const form = useForm({
    resolver: zodResolver(adjustment),
    defaultValues: { addition: start(line.addition), addition_note: line.addition_note, deduction: start(line.deduction), deduction_note: line.deduction_note },
  })
  const dialog = useFormSubmit(form, async (values) => {
    await save.mutateAsync(values)
    toast.success(t('payroll.adjusted'))
  }, onClose)
  return (
    <FormProvider {...form}>
      <FormDialog title={`${t('payroll.adjustTitle')}: ${format.text(line.employee.name)}`} description={t('payroll.adjustText')} submit={t('payroll.adjustSave')} {...dialog} onClose={onClose}>
        <div className="grid gap-4 sm:grid-cols-2">
          <MoneyField name="addition" label={t('payroll.addition')} optional />
          <TextField name="addition_note" label={t('payroll.additionNote')} optional />
          <MoneyField name="deduction" label={t('payroll.deduction')} optional />
          <TextField name="deduction_note" label={t('payroll.deductionNote')} optional />
        </div>
      </FormDialog>
    </FormProvider>
  )
}

const payment = z.object({ paid_on: requiredDate, reference: requiredText })

function PayDialog({ payroll, onClose }: { payroll: Payroll; onClose: () => void }) {
  const { t } = useTranslation('hr')
  const move = useMovePayroll(payroll.id)
  const form = useForm({ resolver: zodResolver(payment), defaultValues: { paid_on: dubaiToday(), reference: '' } })
  const dialog = useFormSubmit(form, async (values) => {
    await move.mutateAsync({ action: 'pay', body: values })
    toast.success(t('payroll.paid'))
  }, onClose)
  return (
    <FormProvider {...form}>
      <FormDialog title={t('payroll.payTitle')} description={t('payroll.payText')} submit={t('payroll.pay')} {...dialog} onClose={onClose}>
        <TextField name="paid_on" label={t('fields.paidOn')} type="date" script="code" />
        <TextField name="reference" label={t('fields.reference')} script="code" />
      </FormDialog>
    </FormProvider>
  )
}
