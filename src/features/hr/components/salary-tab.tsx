import { zodResolver } from '@hookform/resolvers/zod'
import { PlusIcon } from 'lucide-react'
import { useState } from 'react'
import { FormProvider, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { MoneyField, TextField } from '@/components/common/fields'
import { FormDialog } from '@/components/common/form-dialog'
import { DetailsList } from '@/components/common/details-list'
import { Money } from '@/components/common/money'
import { Note } from '@/components/common/note'
import { QueryView } from '@/components/common/states'
import { RowsSkeleton, Widget } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { useFormSubmit } from '@/lib/use-form-submit'
import { useFormat } from '@/lib/use-format'
import { money, optionalMoney, requiredDate } from '@/lib/validation'
import { useSalary, useSetSalary } from '../hooks'
import type { SalaryRecord } from '../types'

const PARTS = ['basic', 'housing', 'transport', 'other'] as const

export function SalaryTab({ employeeId, canEdit }: { employeeId: string; canEdit: boolean }) {
  const { t } = useTranslation('hr')
  const format = useFormat()
  const [editing, setEditing] = useState(false)
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <Note tone="locked">{t('salary.note')}</Note>
      <QueryView query={useSalary(employeeId)} skeleton={<RowsSkeleton />}>
        {({ current, history }) => (
          <>
            <Widget title={t('salary.current')} action={canEdit && <Button variant="outline" onClick={() => setEditing(true)}><PlusIcon />{t('salary.set')}</Button>}>
              {current ? (
                <DetailsList items={[
                  ...PARTS.map((part) => ({ label: t(`salary.${part}`), value: <Money value={current[part]} /> })),
                  { label: t('salary.total'), value: <Money value={current.total} /> },
                  { label: t('salary.from'), value: format.date(current.effective_from) },
                ]} />
              ) : <p className="px-4 pb-4 text-sm text-muted-foreground">{t('salary.none')}</p>}
            </Widget>
            {history.length > 0 && (
              <Widget title={t('salary.history')}>
                <ol className="divide-y border-t text-sm">
                  {history.map((record) => (
                    <li key={record.effective_from} className="flex flex-wrap justify-between gap-x-4 px-4 py-2.5">
                      <span>{t('salary.from')} {format.date(record.effective_from)} <span className="text-muted-foreground">· {format.text(record.recorded_by.name)}</span></span>
                      <span className="font-medium"><Money value={record.total} /></span>
                    </li>
                  ))}
                </ol>
              </Widget>
            )}
            {editing && <SalaryDialog employeeId={employeeId} current={current} onClose={() => setEditing(false)} />}
          </>
        )}
      </QueryView>
    </div>
  )
}

const schema = z.object({ basic: money, housing: optionalMoney, transport: optionalMoney, other: optionalMoney, effective_from: requiredDate })
const start = (value?: string) => (value && value !== '0.00' ? value : '')

function SalaryDialog({ employeeId, current, onClose }: { employeeId: string; current: SalaryRecord | null; onClose: () => void }) {
  const { t } = useTranslation('hr')
  const save = useSetSalary(employeeId)
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: { basic: start(current?.basic), housing: start(current?.housing), transport: start(current?.transport), other: start(current?.other), effective_from: '' },
  })
  const dialog = useFormSubmit(form, async (values) => {
    await save.mutateAsync(values)
    toast.success(t('salary.saved'))
  }, onClose)
  return (
    <FormProvider {...form}>
      <FormDialog title={t('salary.set')} submit={t('salary.save')} {...dialog} onClose={onClose}>
        <div className="grid gap-4 sm:grid-cols-2">
          {PARTS.map((part) => <MoneyField key={part} name={part} label={t(`salary.${part}`)} optional={part !== 'basic'} />)}
        </div>
        <TextField name="effective_from" label={t('salary.from')} hint={t('salary.fromHint')} type="date" script="code" />
      </FormDialog>
    </FormProvider>
  )
}
