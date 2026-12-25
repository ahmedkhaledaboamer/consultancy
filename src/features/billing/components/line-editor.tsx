import { PlusIcon, XIcon } from 'lucide-react'
import { useFieldArray, useFormContext, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { MoneyField, SelectField, TextField } from '@/components/common/fields'
import { Money, Ref } from '@/components/common/money'
import { QueryView } from '@/components/common/states'
import { RowsSkeleton, Widget } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { ApiError } from '@/lib/api-client'
import { useDebounced } from '@/lib/use-debounced'
import { useFormat } from '@/lib/use-format'
import { cn } from '@/lib/utils'
import { useBillable, usePreview } from '../hooks'
import { lineFromItem, linesSchema } from '../schemas'
import { DISCOUNT_TYPES, type BillableItem, type LineInput, type Preview } from '../types'
import { useTaxOptions } from '../use-tax-options'
import { TotalsList } from './totals'

interface Values {
  matter_id: string
  supply_date?: string
  lines: LineInput[]
}

const sameSource = (line: Pick<LineInput, 'kind' | 'source_id'>, item: BillableItem) => line.kind === item.kind && line.source_id === item.source_id

/** The lines of an invoice or quotation, with amounts and totals worked out by the API. */
export function LineEditor({ documentId, billable }: { documentId?: string; billable: boolean }) {
  const { t } = useTranslation('billing')
  const { control } = useFormContext<Values>()
  const { fields, append, remove } = useFieldArray({ control, name: 'lines' })
  const [matter, lines, supply_date] = useWatch({ control, name: ['matter_id', 'lines', 'supply_date'] })
  const items = useBillable(billable ? matter : '', documentId)
  const taxes = useTaxOptions()

  // The preview follows the typing after a short pause, and only once the lines are complete.
  const settled = JSON.parse(useDebounced(JSON.stringify(lines), 300)) as LineInput[]
  const complete = matter !== '' && linesSchema.safeParse(settled).success
  const preview = usePreview({ matter_id: matter, except: documentId, supply_date, lines: settled }, complete)
  const priced = complete && preview.isSuccess && settled.length === lines.length ? preview.data : undefined
  const problems = complete && preview.error instanceof ApiError && preview.error.status === 422
    ? Object.values(preview.error.errors).flatMap((messages) => messages.slice(0, 1))
    : []

  return (
    <>
      {billable && <BillablePicker matter={matter} query={items} lines={lines} onAdd={(added) => append(added)} />}
      <Widget
        title={t('lines.title')}
        action={
          <Button
            type="button"
            variant="outline"
            onClick={() => append({
              kind: 'other', source_id: null, description: '', quantity: '1', unit_price: '', discount_type: 'none', discount_value: '',
              tax_category: taxes[0]?.value ?? '',
            })}
          >
            <PlusIcon />{t('lines.addOther')}
          </Button>
        }
      >
        {fields.length === 0 ? (
          <p className="border-t px-4 py-8 text-center text-sm text-muted-foreground">{t('lines.none')}</p>
        ) : (
          <ol className="divide-y border-t">
            {fields.map((field, index) => (
              <Line
                key={field.id}
                index={index}
                line={lines[index] ?? field}
                item={items.data?.find((item) => sameSource(field, item))}
                taxes={taxes}
                priced={priced?.lines[index]}
                busy={preview.isPlaceholderData}
                onRemove={() => remove(index)}
              />
            ))}
          </ol>
        )}
      </Widget>
      <Widget title={t('totals.title')}>
        <div role="status" className={cn('px-4 pb-4', preview.isPlaceholderData && 'opacity-60')}>
          {priced ? (
            <TotalsList totals={priced.totals} />
          ) : problems.length > 0 ? (
            <div className="text-sm text-destructive">
              <p className="font-medium">{t('totals.fix')}</p>
              <ul>{problems.map((problem, index) => <li key={index}>{problem}</li>)}</ul>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{t('totals.pending')}</p>
          )}
        </div>
      </Widget>
    </>
  )
}

function Line({
  index, line, item, taxes, priced, busy, onRemove,
}: {
  index: number
  line: LineInput
  item?: BillableItem
  taxes: { value: string; label: string }[]
  priced?: Preview['lines'][number]
  busy: boolean
  onRemove: () => void
}) {
  const { t } = useTranslation('billing')
  const format = useFormat()
  const number = index + 1
  const sourced = line.kind !== 'other'
  // A fixed fee can be billed in parts. Every other source has its own quantity and price.
  const inParts = Boolean(item?.max_amount)
  return (
    <li>
      <fieldset className="grid gap-3 p-4">
        <legend className="sr-only">{t('lines.line', { number })}</legend>
        <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
          <span>{format.number(number)}. {t(`lines.kind.${line.kind}`)}</span>
          <Button type="button" variant="ghost" size="icon-sm" aria-label={t('lines.remove', { number })} onClick={onRemove}><XIcon /></Button>
        </div>
        <TextField name={`lines.${index}.description`} label={t('lines.description')} />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {sourced
            ? <Fixed label={t(line.kind === 'time' ? 'lines.hours' : 'lines.quantity')}><Ref>{line.quantity}</Ref></Fixed>
            : <TextField name={`lines.${index}.quantity`} label={t('lines.quantity')} script="code" inputMode="decimal" />}
          {sourced && !inParts
            ? <Fixed label={t('lines.price')}><Money value={line.unit_price} /></Fixed>
            : <MoneyField name={`lines.${index}.unit_price`} label={t('lines.price')} hint={item?.max_amount ? t('lines.upTo', { amount: format.money(item.max_amount) }) : undefined} />}
          <SelectField name={`lines.${index}.discount_type`} label={t('lines.discountType')} options={DISCOUNT_TYPES.map((value) => ({ value, label: t(`lines.discount.${value}`) }))} />
          {line.discount_type !== 'none' && (
            <TextField name={`lines.${index}.discount_value`} label={t('lines.discountValue')} script="code" inputMode="decimal" suffix={line.discount_type === 'percent' ? '%' : undefined} />
          )}
          <SelectField key={taxes.length} name={`lines.${index}.tax_category`} label={t('lines.tax')} options={taxes} />
        </div>
        {priced && (
          <dl className={cn('flex flex-wrap justify-end gap-x-5 gap-y-1 text-sm', busy && 'opacity-60')}>
            {(['net', 'vat', 'total'] as const).map((key) => (
              <div key={key} className="flex gap-1.5">
                <dt className="text-muted-foreground">{t(`lines.${key}`)}</dt>
                <dd className={cn(key === 'total' && 'font-medium')}><Money value={priced[key]} /></dd>
              </div>
            ))}
          </dl>
        )}
      </fieldset>
    </li>
  )
}

function Fixed({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid content-start gap-1.5 text-sm">
      <span className="leading-none font-medium">{label}</span>
      <span className="flex h-8 items-center rounded-lg bg-muted px-2.5">{children}</span>
    </div>
  )
}

function BillablePicker({
  matter, query, lines, onAdd,
}: {
  matter: string
  query: ReturnType<typeof useBillable>
  lines: LineInput[]
  onAdd: (lines: LineInput[]) => void
}) {
  const { t } = useTranslation('billing')
  const format = useFormat()
  const free = (query.data ?? []).filter((item) => !lines.some((line) => sameSource(line, item)))
  return (
    <Widget
      title={t('lines.available')}
      description={t('lines.availableHint')}
      action={matter && free.length > 1 && (
        <Button type="button" variant="outline" onClick={() => onAdd(free.map((item) => lineFromItem(item, format.text)))}>{t('lines.addAll')}</Button>
      )}
    >
      {!matter ? (
        <p className="border-t px-4 py-6 text-center text-sm text-muted-foreground">{t('lines.chooseMatter')}</p>
      ) : (
        <QueryView
          query={query}
          skeleton={<RowsSkeleton />}
          isEmpty={() => free.length === 0}
          empty={<p className="border-t px-4 py-6 text-center text-sm text-muted-foreground">{t('lines.nothing')}</p>}
        >
          {() => (
            <ul className="max-h-80 divide-y overflow-y-auto border-t text-sm">
              {free.map((item) => (
                <li key={`${item.kind}-${item.source_id}`} className="flex items-center gap-3 px-4 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p><bdi>{format.text(item.description)}</bdi></p>
                    <p className="text-muted-foreground">
                      {[t(`lines.kind.${item.kind}`), item.user && format.text(item.user.name), item.date && format.date(item.date)].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <span className="font-medium"><Money value={item.max_amount ?? item.amount} /></span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label={t('lines.addOf', { description: format.text(item.description) })}
                    onClick={() => onAdd([lineFromItem(item, format.text)])}
                  >
                    {t('lines.add')}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </QueryView>
      )}
    </Widget>
  )
}
