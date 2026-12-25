import { zodResolver } from '@hookform/resolvers/zod'
import { FormProvider, useForm, useFormContext, useWatch } from 'react-hook-form'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { ActionDialog } from '@/components/common/action-dialog'
import { SelectField, TextField } from '@/components/common/fields'
import { FormDialog } from '@/components/common/form-dialog'
import { Note } from '@/components/common/note'
import { ReasonDialog } from '@/components/common/reason-dialog'
import { Widget } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { ApiError } from '@/lib/api-client'
import { useDebounced } from '@/lib/use-debounced'
import { useFormSubmit } from '@/lib/use-form-submit'
import { useFormat } from '@/lib/use-format'
import { requiredDate, requiredText, text } from '@/lib/validation'
import { useDecideLeave, useEmployees, useLeavePreview, useLeaveTypes, useRequestLeave, useWithdrawLeave } from '../hooks'
import type { LeaveInput, LeaveRequest, MyLeave } from '../types'
import { LeaveStatusBadge } from './hr-badges'

/** The figures come from the API as a sample. They are never presented as the law. */
export function LeaveBalances({ leave }: { leave: MyLeave }) {
  const { t } = useTranslation('hr')
  const format = useFormat()
  return (
    <Widget title={t('leave.balances', { year: `\u2066${leave.year}\u2069` })}>
      <ul className="grid gap-px border-y bg-border sm:grid-cols-2">
        {leave.balances.map(({ type, taken, pending, remaining }) => (
          <li key={type.code} className="grid content-start gap-2 bg-card px-4 py-3 text-sm">
            <h3 className="font-medium">{format.text(type.name)}</h3>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5">
              <Figure label={t('leave.remaining')} value={remaining === null ? t('leave.noLimit') : format.number(remaining)} strong />
              <Figure label={t('leave.taken')} value={format.number(taken)} />
              <Figure label={t('leave.pending')} value={format.number(pending)} />
              {type.days_per_year !== null && <Figure label={t('leave.allowance')} value={`${format.number(type.days_per_year)} ${t(`leave.${type.counts}`)}`} />}
            </dl>
          </li>
        ))}
      </ul>
      {leave.balances.some(({ type }) => !type.verified) && <Note tone="warning" className="m-4">{t('leave.unverified')}</Note>}
    </Widget>
  )
}

function Figure({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return <div><dt className="text-muted-foreground">{label}</dt><dd className={strong ? 'font-semibold' : undefined}>{value}</dd></div>
}

/** Requests of one person. */
export function LeaveHistory({ requests }: { requests: LeaveRequest[] }) {
  const { t } = useTranslation('hr')
  const format = useFormat()
  return (
    <Widget title={t('leave.requests')}>
      {requests.length === 0 ? <p className="px-4 pb-4 text-sm text-muted-foreground">{t('leave.none')}</p> : (
        <ul className="divide-y border-t text-sm">
          {requests.map((request) => (
            <li key={request.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-4 py-3">
              <div className="grid min-w-0 gap-0.5">
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  {request.type ? t(`leave.type.${request.type}`) : t('leave.hiddenType')} <LeaveStatusBadge status={request.status} />
                </p>
                <p>{format.date(request.from)} – {format.date(request.to)} · {t('fields.days')}: {format.number(request.days)}</p>
                {request.note && format.text(request.note) && <p className="text-muted-foreground"><bdi>{format.text(request.note)}</bdi></p>}
                {request.rejection && <p className="text-destructive">{t('leave.reason', { reason: format.text(request.rejection) })}</p>}
                {request.decided_by && request.decided_at && <p className="text-muted-foreground">{t('leave.decidedBy', { name: format.text(request.decided_by.name), date: format.date(request.decided_at) })}</p>}
              </div>
              <LeaveActions request={request} />
            </li>
          ))}
        </ul>
      )}
    </Widget>
  )
}

/** Buttons for what this user may do with a request, and why they may not. */
export function LeaveActions({ request }: { request: LeaveRequest }) {
  const { t } = useTranslation('hr')
  const format = useFormat()
  const [step, setStep] = useState<'approve' | 'reject' | 'withdraw'>()
  const decide = useDecideLeave(request.id)
  const withdraw = useWithdrawLeave()
  const { can } = request
  const name = format.text(request.employee.name)
  const close = () => setStep(undefined)
  const facts = [
    { label: t('fields.employee'), value: name },
    { label: t('fields.from'), value: format.date(request.from) },
    { label: t('fields.to'), value: format.date(request.to) },
    { label: t('fields.days'), value: format.number(request.days) },
  ]
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {can.approve && (
        <>
          <Button size="sm" aria-label={t('leave.approveOf', { name })} onClick={() => setStep('approve')}>{t('leave.approve')}</Button>
          <Button size="sm" variant="outline" aria-label={t('leave.rejectOf', { name })} onClick={() => setStep('reject')}>{t('leave.reject')}</Button>
        </>
      )}
      {can.withdraw && <Button size="sm" variant="outline" aria-label={t('leave.withdrawOf', { from: format.date(request.from) })} onClick={() => setStep('withdraw')}>{t('leave.withdraw')}</Button>}
      {can.blocked && <p className="max-w-64 text-xs whitespace-normal text-muted-foreground">{format.text(can.blocked)}</p>}
      {step === 'approve' && (
        <ActionDialog title={t('leave.approveTitle')} description={t('leave.approveText')} confirm={t('leave.approve')} facts={facts} onClose={close}
          onConfirm={async () => {
            await decide.mutateAsync({ decision: 'approved' })
            toast.success(t('leave.approved'))
          }}
        />
      )}
      {step === 'reject' && (
        <ReasonDialog title={t('leave.rejectTitle')} description={t('leave.rejectText')} submit={t('leave.reject')} destructive onClose={close}
          onSubmit={async (reason) => {
            await decide.mutateAsync({ decision: 'rejected', reason })
            toast.success(t('leave.rejected'))
          }}
        />
      )}
      {step === 'withdraw' && (
        <ActionDialog title={t('leave.withdrawTitle')} description={t('leave.withdrawText')} confirm={t('leave.withdraw')} destructive facts={facts} onClose={close}
          onConfirm={async () => {
            await withdraw.mutateAsync(request.id)
            toast.success(t('leave.withdrawn'))
          }}
        />
      )}
    </div>
  )
}

const schema = (chooses: boolean) =>
  z.object({ employee_id: chooses ? requiredText : text, type: requiredText, from: requiredDate, to: requiredDate, note: text })

/** `mode` "self" is one's own leave. HR records it for others, for one person or anybody. */
export function LeaveDialog({ mode, employeeId, onClose }: { mode: 'self' | 'hr'; employeeId?: string; onClose: () => void }) {
  const { t } = useTranslation('hr')
  const format = useFormat()
  const types = useLeaveTypes()
  const chooses = mode === 'hr' && !employeeId
  const form = useForm({ resolver: zodResolver(schema(chooses)), defaultValues: { employee_id: employeeId ?? '', type: '', from: '', to: '', note: '' } })
  const employee = useWatch({ control: form.control, name: 'employee_id' })
  const save = useRequestLeave(mode === 'hr' ? employee : undefined)
  const dialog = useFormSubmit(form, async ({ type, from, to, note }) => {
    await save.mutateAsync({ type, from, to, note })
    toast.success(t('leave.sent'))
  }, onClose)
  return (
    <FormProvider {...form}>
      <FormDialog title={t('leave.requestTitle')} submit={t('leave.submit')} {...dialog} onClose={onClose}>
        {chooses && <EmployeeField />}
        <SelectField name="type" label={t('fields.type')} options={(types.data ?? []).map(({ code, name }) => ({ value: code, label: format.text(name) }))} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField name="from" label={t('fields.from')} type="date" script="code" />
          <TextField name="to" label={t('fields.to')} type="date" script="code" />
        </div>
        <DayCount employee={mode === 'hr' ? employee : undefined} mode={mode} />
        <TextField name="note" label={t('fields.note')} hint={t('leave.noteHint')} optional />
      </FormDialog>
    </FormProvider>
  )
}

function EmployeeField() {
  const { t } = useTranslation('hr')
  const format = useFormat()
  const employees = useEmployees({ status: 'active', per_page: 100 })
  return <SelectField name="employee_id" label={t('fields.employee')} options={(employees.data?.data ?? []).map(({ id, name }) => ({ value: id, label: format.text(name) }))} />
}

function DayCount({ employee, mode }: { employee?: string; mode: 'self' | 'hr' }) {
  const { t } = useTranslation('hr')
  const format = useFormat()
  const { control } = useFormContext<LeaveInput>()
  const types = useLeaveTypes()
  const [type, from, to] = useWatch({ control, name: ['type', 'from', 'to'] })
  const input = JSON.parse(useDebounced(JSON.stringify({ type, from, to, note: '' }), 300)) as LeaveInput
  const ready = Boolean(input.type && input.from && input.to) && (mode === 'self' || Boolean(employee))
  const { data, error } = useLeavePreview(input, employee, ready)
  const problem = ready && error instanceof ApiError && error.status === 422 ? Object.values(error.errors)[0]?.[0] : undefined
  return (
    <div role="status" className="rounded-lg border bg-muted/50 p-3 text-sm">
      {ready && data
        ? <p>{t('leave.takes', { days: format.number(data.days) })} {data.remaining_after !== null && t('leave.after', { days: format.number(data.remaining_after) })}</p>
        : problem ? <p className="text-destructive">{problem}</p> : <p className="text-muted-foreground">{t('leave.counting')}</p>}
      {types.data?.some(({ verified }) => !verified) && <p className="mt-1.5 text-xs text-muted-foreground">{t('leave.unverified')}</p>}
    </div>
  )
}
