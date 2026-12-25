import type { ReactNode } from 'react'
import { Money, Ref } from '@/components/common/money'
import { Bilingual, PrintField } from '@/components/common/print-sheet'
import type { LocalizedText } from '@/lib/types'
import { useBoth } from '@/lib/use-both'
import { useFormat } from '@/lib/use-format'
import type { FirmProfile, InvoiceLine, Party, Totals } from '../types'

export function SheetHeader({ firm, title, children }: { firm: FirmProfile; title: LocalizedText; children: ReactNode }) {
  const { language } = useFormat()
  const other = language === 'ar' ? 'en' : 'ar'
  return (
    <header className="flex items-start justify-between gap-8 border-b-2 pb-5" style={{ borderColor: 'var(--primary)' }}>
      <div className="grid gap-3">
        <img src="/logo-print.webp" alt={firm.name[language]} width={176} height={112} />
      </div>
      <div className="w-[95mm]">
        <h1 className="text-end text-xl font-semibold" style={{ color: 'var(--primary)' }}>
          <span lang={language}>{title[language]}</span>
          <span lang={other} className="block text-base">{title[other]}</span>
        </h1>
        <dl className="mt-3 grid gap-1">{children}</dl>
      </div>
    </header>
  )
}

export function Parties({ firm, client }: { firm: FirmProfile; client: Party }) {
  const both = useBoth('billing')
  return (
    <section className="grid grid-cols-2 gap-8 py-5">
      <PartyBlock title={both('print.supplier')} name={firm.name} address={firm.address} trn={firm.trn} />
      <PartyBlock title={both('print.client')} name={client.name} address={client.address} trn={client.trn} />
    </section>
  )
}

function PartyBlock({ title, name, address, trn }: { title: LocalizedText; name: LocalizedText; address: LocalizedText; trn: string | null }) {
  const both = useBoth('billing')
  return (
    <div className="grid content-start gap-1">
      <h2 className="print-muted text-xs"><Bilingual text={title} /></h2>
      <p className="font-semibold"><Bilingual text={name} stacked /></p>
      <p><Bilingual text={address} stacked /></p>
      <p><span className="print-muted"><Bilingual text={both('print.trn')} />:</span> {trn ? <Ref>{trn}</Ref> : <Bilingual text={both('print.noTrn')} />}</p>
    </div>
  )
}

const Head = ({ label, end = false }: { label: LocalizedText; end?: boolean }) => (
  <th scope="col" className={end ? 'text-end' : 'text-start'}><Bilingual text={label} stacked /></th>
)

export function SheetLines({ lines, hidden }: { lines: InvoiceLine[]; hidden: LocalizedText }) {
  const both = useBoth('billing')
  const format = useFormat()
  return (
    <table className="print-table">
      <thead>
        <tr>
          <th scope="col" className="text-start">#</th>
          <Head label={both('print.description')} />
          <Head label={both('print.quantity')} end />
          <Head label={both('print.price')} end />
          <Head label={both('print.discount')} end />
          <Head label={both('print.net')} end />
          <Head label={both('print.rate')} end />
          <Head label={both('print.vat')} end />
          <Head label={both('print.total')} end />
        </tr>
      </thead>
      <tbody>
        {lines.map((line, index) => (
          <tr key={line.id}>
            <td>{format.number(index + 1)}</td>
            <td><Bilingual text={line.description ?? hidden} stacked /></td>
            <td className="text-end"><Ref>{line.quantity}</Ref></td>
            <td className="text-end"><Plain value={line.unit_price} /></td>
            <td className="text-end"><Plain value={line.discount} /></td>
            <td className="text-end"><Plain value={line.net} /></td>
            <td className="text-end"><Ref>{format.number(line.tax_rate)}%</Ref></td>
            <td className="text-end"><Plain value={line.vat} /></td>
            <td className="text-end font-medium"><Plain value={line.total} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** In tables the currency is stated once, so the columns stay narrow. */
export function Plain({ value }: { value: string }) {
  const format = useFormat()
  return <bdi dir="ltr" className="whitespace-nowrap tabular-nums">{format.amount(value)}</bdi>
}

export function SheetTotals({ totals, extra = [] }: { totals: Totals; extra?: { label: LocalizedText; value: string }[] }) {
  const both = useBoth('billing')
  const format = useFormat()
  return (
    <section className="grid grid-cols-2 items-start gap-8 pt-5 break-inside-avoid">
      <div>
        <table className="print-table">
          <thead>
            <tr>
              <Head label={both('print.taxSummary')} />
              <Head label={both('print.net')} end />
              <Head label={both('print.vat')} end />
            </tr>
          </thead>
          <tbody>
            {totals.taxes.map((tax) => (
              <tr key={tax.category}>
                <td><Bilingual text={tax.name} stacked /> <Ref>{format.number(tax.rate)}%</Ref></td>
                <td className="text-end"><Plain value={tax.net} /></td>
                <td className="text-end"><Plain value={tax.vat} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="print-muted mt-3"><Bilingual text={both('print.allAmounts')} stacked /></p>
      </div>
      <dl className="grid gap-1.5">
        <PrintField label={both('totals.subtotal')}><Money value={totals.subtotal} /></PrintField>
        {totals.discount !== '0.00' && <PrintField label={both('totals.discount')}><Money value={totals.discount} /></PrintField>}
        <PrintField label={both('totals.net')}><Money value={totals.net} /></PrintField>
        <PrintField label={both('totals.vat')}><Money value={totals.vat} /></PrintField>
        <PrintField total label={both('totals.total')}><Money value={totals.total} /></PrintField>
        {extra.map((row) => <PrintField key={row.label.en} label={row.label}><Money value={row.value} /></PrintField>)}
      </dl>
    </section>
  )
}

export function SheetFooter({ firm, bank = false }: { firm: FirmProfile; bank?: boolean }) {
  const both = useBoth('billing')
  return (
    <footer className="mt-auto grid gap-3 pt-8 break-inside-avoid">
      {bank && (
        <section className="grid gap-1 border-t pt-3">
          <h2 className="font-semibold"><Bilingual text={both('print.bank')} /></h2>
          <p><Bilingual text={firm.bank.name} /></p>
          <dl className="grid gap-1">
            <PrintField label={both('print.accountName')}><Bilingual text={firm.bank.account_name} /></PrintField>
            <PrintField label={both('print.iban')}><Ref>{firm.bank.iban}</Ref></PrintField>
            <PrintField label={both('print.swift')}><Ref>{firm.bank.swift}</Ref></PrintField>
          </dl>
        </section>
      )}
      <p className="print-muted border-t pt-3 text-center text-xs">
        <Ref>{firm.phone}</Ref> · <Ref>{firm.email}</Ref> · <Bilingual text={both('print.licence')} /> <Ref>{firm.licence}</Ref>
      </p>
      {firm.placeholder && <p className="print-muted text-center text-xs"><Bilingual text={both('print.placeholder')} stacked /></p>}
    </footer>
  )
}
