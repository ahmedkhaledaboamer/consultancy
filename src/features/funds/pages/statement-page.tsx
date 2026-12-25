import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { MatterName } from '@/components/common/matter-link'
import { Money, Ref } from '@/components/common/money'
import { Bilingual, PrintField, PrintSheet } from '@/components/common/print-sheet'
import { PageLoader, QueryView } from '@/components/common/states'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Plain, SheetFooter, SheetHeader } from '@/features/billing/components/print-parts'
import type { LocalizedText } from '@/lib/types'
import { useBoth } from '@/lib/use-both'
import { useFormat } from '@/lib/use-format'
import { useClientBalance, useStatement } from '../hooks'
import type { FundsStatement } from '../types'

export function StatementPage() {
  const { t } = useTranslation('funds')
  const format = useFormat()
  const [params, setParams] = useSearchParams()
  const read = (key: string) => params.get(key) ?? ''
  const client = read('client')
  const set = (key: string, value: string) =>
    setParams((current) => {
      if (value) current.set(key, value)
      else current.delete(key)
      return current
    }, { replace: true })
  const balance = useClientBalance(client)
  const query = useStatement({ client, matter: read('matter'), from: read('from'), to: read('to') })
  const matters = (balance.data?.matters ?? []).flatMap(({ matter }) => (matter.restricted ? [] : [matter]))
  return (
    <PrintSheet
      title={t('statement.title')}
      back={`/client-funds/${client}`}
      tools={
        <div role="group" aria-label={t('statement.options')} className="flex flex-wrap items-center gap-2">
          <NativeSelect aria-label={t('statement.matter')} value={read('matter')} onChange={(event) => set('matter', event.target.value)} className="max-w-56">
            <option value="">{t('statement.allMatters')}</option>
            {matters.map((matter) => <option key={matter.id} value={matter.id}>{format.text(matter.title)}</option>)}
          </NativeSelect>
          {(['from', 'to'] as const).map((key) => (
            <label key={key} className="flex items-center gap-1.5 text-muted-foreground">
              {t(`statement.${key}`)}
              <Input type="date" dir="ltr" value={read(key)} onChange={(event) => set(key, event.target.value)} className="w-36 text-foreground" />
            </label>
          ))}
        </div>
      }
    >
      <QueryView page query={query} skeleton={<PageLoader />}>{(statement) => <Statement statement={statement} />}</QueryView>
    </PrintSheet>
  )
}

function Statement({ statement }: { statement: FundsStatement }) {
  const both = useBoth('funds')
  const format = useFormat()
  const { client, matter, movements } = statement
  const head = (label: LocalizedText, end = false) => <th scope="col" className={end ? 'text-end' : 'text-start'}><Bilingual text={label} stacked /></th>
  return (
    <>
      <SheetHeader firm={statement.firm} title={both('statement.title')}>
        <PrintField label={both('statement.period')}>{format.date(statement.from)} – {format.date(statement.to)}</PrintField>
        <PrintField label={both('statement.clientNumber')}><Ref>{client.id}</Ref></PrintField>
        <PrintField label={both('statement.prepared')}>{format.date(statement.prepared_at)}</PrintField>
      </SheetHeader>
      <section className="grid grid-cols-2 gap-8 py-5">
        <div className="grid content-start gap-1">
          <h2 className="print-muted text-xs"><Bilingual text={both('statement.client')} /></h2>
          <p className="font-semibold"><Bilingual text={client.name} stacked /></p>
          <p><Bilingual text={client.address} stacked /></p>
          <p className="pt-2"><span className="print-muted"><Bilingual text={both('statement.matter')} />:</span>{' '}
            {!matter ? <Bilingual text={both('statement.all')} /> : matter.restricted ? <MatterName matter={matter} /> : <><Bilingual text={matter.title} /> (<Ref>{matter.id}</Ref>)</>}
          </p>
        </div>
        <dl className="grid content-start gap-1.5">
          <PrintField label={both('statement.opening')}><Money value={statement.opening} /></PrintField>
          <PrintField label={both('statement.in')}><Money value={statement.money_in} /></PrintField>
          <PrintField label={both('statement.out')}><Money value={statement.money_out} /></PrintField>
          <PrintField total label={both('statement.closing')}><Money value={statement.closing} /></PrintField>
        </dl>
      </section>
      <p className="print-funds"><Bilingual text={both('statement.note')} stacked /></p>
      {movements.length === 0 ? (
        <p className="py-8 text-center"><Bilingual text={both('statement.none')} stacked /></p>
      ) : (
        <table className="print-table">
          <thead>
            <tr>
              {head(both('fields.date'))}
              {head(both('fields.type'))}
              {head(both('fields.reason'))}
              {head(both('statement.in'), true)}
              {head(both('statement.out'), true)}
              {head(both('fields.after'), true)}
            </tr>
          </thead>
          <tbody>
            {movements.map((movement) => (
              <tr key={movement.id}>
                <td className="whitespace-nowrap">{format.date(movement.date)}<br /><Ref>{movement.id}</Ref></td>
                <td><Bilingual text={both(`type.${movement.type}`)} stacked /></td>
                <td>
                  <Bilingual text={movement.reason ?? both('movement.hidden')} stacked />
                  <span className="print-muted"><Ref>{movement.reference}</Ref>{movement.invoice_id && <> · <Ref>{movement.invoice_id}</Ref></>}</span>
                </td>
                <td className="text-end">{movement.direction === 'in' && <Plain value={movement.amount} />}</td>
                <td className="text-end">{movement.direction === 'out' && <Plain value={movement.amount} />}</td>
                <td className="text-end font-medium">{movement.balance_after && <Plain value={movement.balance_after} />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <SheetFooter firm={statement.firm} />
    </>
  )
}
