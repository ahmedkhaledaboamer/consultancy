import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { Money, Ref } from '@/components/common/money'
import { Note } from '@/components/common/note'
import { EmptyState, QueryView } from '@/components/common/states'
import { RowsSkeleton, Widget } from '@/components/common/widget'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useFormat } from '@/lib/use-format'
import { RangeFields } from '../components/range-fields'
import { useLedger } from '../hooks'
import { presetRange } from '../range'
import type { AccountLedger } from '../types'

/** Everything that moved one account, with the balance after each entry. */
export function AccountPage() {
  const id = useParams().id!
  const [range, setRange] = useState(() => presetRange('year'))
  return (
    <QueryView page query={useLedger(id, range)} skeleton={<RowsSkeleton />}>
      {(ledger) => <Ledger ledger={ledger} controls={<RangeFields range={range} onChange={setRange} />} />}
    </QueryView>
  )
}

function Ledger({ ledger, controls }: { ledger: AccountLedger; controls: React.ReactNode }) {
  const { t } = useTranslation('accounting')
  const format = useFormat()
  const { account } = ledger
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <header>
        <p className="text-sm text-muted-foreground"><Link to="/accounting" className="underline underline-offset-4">{t('title')}</Link> · <Ref>{account.code}</Ref> · {t(`type.${account.type}`)}</p>
        <h1 className="text-2xl font-semibold text-balance">{format.text(account.name)}</h1>
      </header>
      {account.control && <Note tone={account.client_money ? 'funds' : 'locked'}>{t(account.client_money ? 'accounts.clientNote' : 'accounts.automaticNote')}</Note>}
      {controls}
      <Widget title={t('ledger.title')} description={`${format.date(ledger.from)} – ${format.date(ledger.to)}`}>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 border-t px-4 py-3 text-sm sm:grid-cols-4">
          {(['opening', 'debit', 'credit', 'closing'] as const).map((key) => (
            <div key={key}><dt className="text-muted-foreground">{t(`fields.${key}`)}</dt><dd className="font-semibold"><Money value={ledger[key]} /></dd></div>
          ))}
        </dl>
        {ledger.rows.length === 0 ? <EmptyState title={t('ledger.empty')} className="border-t py-10" /> : (
          <div className="border-t">
            <Table aria-label={t('ledger.title')} className="cards-on-mobile">
              <TableHeader>
                <TableRow>
                  <TableHead scope="col" className="ps-4">{t('fields.number')}</TableHead>
                  <TableHead scope="col">{t('fields.date')}</TableHead>
                  {(['debit', 'credit', 'runningBalance'] as const).map((key) => <TableHead key={key} scope="col" className="text-end last:pe-4">{t(`fields.${key}`)}</TableHead>)}
                </TableRow>
              </TableHeader>
              <TableBody>
                {ledger.rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell data-label={t('fields.number')} className="ps-4">
                      <span className="grid whitespace-normal">
                        <Link to={`/accounting/entries/${row.entry_id}`} className="text-primary underline-offset-4 hover:underline"><Ref>{row.entry_id}</Ref></Link>
                        <bdi>{format.text(row.description)}</bdi>
                      </span>
                    </TableCell>
                    <TableCell data-label={t('fields.date')}>{format.date(row.date)}</TableCell>
                    <TableCell data-label={t('fields.debit')} className="text-end">{row.debit ? <Money value={row.debit} /> : '—'}</TableCell>
                    <TableCell data-label={t('fields.credit')} className="text-end">{row.credit ? <Money value={row.credit} /> : '—'}</TableCell>
                    <TableCell data-label={t('fields.runningBalance')} className="pe-4 text-end font-medium"><Money value={row.balance} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Widget>
    </div>
  )
}
