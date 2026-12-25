import { zodResolver } from '@hookform/resolvers/zod'
import { PlusIcon, Trash2Icon } from 'lucide-react'
import { useState } from 'react'
import { FormProvider, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { ActionDialog } from '@/components/common/action-dialog'
import { SelectField, TextField } from '@/components/common/fields'
import { FormDialog } from '@/components/common/form-dialog'
import { Ref } from '@/components/common/money'
import { Note } from '@/components/common/note'
import { QueryView } from '@/components/common/states'
import { StatusBadge } from '@/components/common/status-badge'
import { RowsSkeleton, Widget } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { useCan } from '@/features/auth/hooks'
import { useFormSubmit } from '@/lib/use-form-submit'
import { useFormat } from '@/lib/use-format'
import { requiredDate, requiredText } from '@/lib/validation'
import { useAddTaxRate, useRemoveTaxRate, useTaxRates } from '../hooks'
import type { TaxCategoryRates, TaxRate } from '../types'

const TONES = { current: 'success', planned: 'warning', past: 'neutral' } as const

export function TaxPanel() {
  const { t } = useTranslation('settings')
  const format = useFormat()
  const can = useCan()
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState<TaxRate>()
  const remove = useRemoveTaxRate()
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <Note tone="warning">{t('tax.note')}</Note>
      <QueryView query={useTaxRates()} skeleton={<RowsSkeleton />}>
        {(categories) => (
          <>
            <Widget title={t('tabs.tax')} action={can('settings.manage') && <Button onClick={() => setAdding(true)}><PlusIcon />{t('tax.add')}</Button>}>
              <ul className="divide-y border-t text-sm">
                {categories.map((category) => (
                  <li key={category.code} className="grid gap-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
                    <div>
                      <h3 className="font-medium">{format.text(category.name)}</h3>
                      {category.fixed && <p className="text-muted-foreground">{t('tax.fixed')}</p>}
                    </div>
                    <ul className="grid gap-1.5">
                      {category.rates.map((rate) => (
                        <li key={rate.id} className="flex min-h-7 flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="w-14 font-semibold tabular-nums"><Ref>{format.number(rate.rate)}%</Ref></span>
                          <span className="text-muted-foreground">{t('tax.since', { date: format.date(rate.effective_from) })}</span>
                          <StatusBadge tone={TONES[rate.state]}>{t(`tax.${rate.state}`)}</StatusBadge>
                          {rate.can_remove && <Button variant="ghost" size="icon-sm" aria-label={t('tax.removeOf', { date: format.date(rate.effective_from) })} onClick={() => setRemoving(rate)}><Trash2Icon /></Button>}
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            </Widget>
            {adding && <RateDialog categories={categories} onClose={() => setAdding(false)} />}
          </>
        )}
      </QueryView>
      {removing && (
        <ActionDialog
          title={t('tax.removeTitle')}
          description={t('tax.removeText')}
          confirm={t('tax.remove')}
          destructive
          facts={[{ label: t('tax.rate'), value: <Ref>{format.number(removing.rate)}%</Ref> }, { label: t('tax.from'), value: format.date(removing.effective_from) }]}
          onConfirm={async () => {
            await remove.mutateAsync(removing.id)
            toast.success(t('tax.removed'))
          }}
          onClose={() => setRemoving(undefined)}
        />
      )}
    </div>
  )
}

const schema = z.object({ category: requiredText, rate: requiredText, effective_from: requiredDate })

function RateDialog({ categories, onClose }: { categories: TaxCategoryRates[]; onClose: () => void }) {
  const { t } = useTranslation('settings')
  const format = useFormat()
  const save = useAddTaxRate()
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { category: '', rate: '', effective_from: '' } })
  const dialog = useFormSubmit(form, async (values) => {
    await save.mutateAsync(values)
    toast.success(t('tax.saved'))
  }, onClose)
  return (
    <FormProvider {...form}>
      <FormDialog title={t('tax.addTitle')} description={t('tax.addText')} submit={t('tax.save')} {...dialog} onClose={onClose}>
        <SelectField name="category" label={t('tax.category')} options={categories.filter((category) => !category.fixed).map(({ code, name }) => ({ value: code, label: format.text(name) }))} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField name="rate" label={t('tax.rate')} script="code" inputMode="decimal" suffix="%" />
          <TextField name="effective_from" label={t('tax.from')} type="date" script="code" />
        </div>
      </FormDialog>
    </FormProvider>
  )
}
