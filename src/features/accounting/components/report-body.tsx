import { CircleCheckIcon, TriangleAlertIcon } from 'lucide-react'
import { createContext, useContext, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Ref } from '@/components/common/money'
import { Bilingual } from '@/components/common/print-sheet'
import { StatusBadge } from '@/components/common/status-badge'
import type { LocalizedText } from '@/lib/types'
import { useBoth } from '@/lib/use-both'
import { useFormat } from '@/lib/use-format'
import { cn } from '@/lib/utils'
import type {
  AccountRef, BalanceSheet, ProfitLoss, Reconciliation, ReportData, ReportLine, ReportName, TrialBalance, VatRow, VatSummary,
} from '../types'

/** The same report on screen, in one language, and on paper, in both. */
const OnPaper = createContext(false)

function Words({ text }: { text: LocalizedText }) {
  const format = useFormat()
  return useContext(OnPaper) ? <Bilingual text={text} stacked /> : format.text(text)
}

function Amount({ value }: { value: string }) {
  const format = useFormat()
  return <bdi dir="ltr" className="whitespace-nowrap tabular-nums">{format.amount(value)}</bdi>
}

function ReportTable({ label, head, children }: { label: LocalizedText; head: { text: LocalizedText; end?: boolean }[]; children: ReactNode }) {
  const paper = useContext(OnPaper)
  const format = useFormat()
  const table = (
    <table className={paper ? 'print-table' : 'w-full text-sm [&_td]:px-4 [&_td]:py-2 [&_th]:px-4 [&_th]:py-2'}>
      <caption className="sr-only">{format.text(label)}</caption>
      <thead>
        <tr className={paper ? undefined : 'border-b text-muted-foreground'}>
          {head.map(({ text, end }, index) => <th key={index} scope="col" className={cn(end ? 'text-end' : 'text-start', !paper && 'font-medium')}><Words text={text} /></th>)}
        </tr>
      </thead>
      <tbody className={paper ? undefined : 'divide-y'}>{children}</tbody>
    </table>
  )
  // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a wide table scrolls, so the keyboard must reach it.
  return paper ? table : <div role="region" aria-label={format.text(label)} tabIndex={0} className="overflow-x-auto outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">{table}</div>
}

function AccountName({ account }: { account: AccountRef }) {
  const paper = useContext(OnPaper)
  const name = <Words text={account.name} />
  return (
    <span className="flex gap-2">
      <span className={paper ? 'print-muted' : 'text-muted-foreground'}><Ref>{account.code}</Ref></span>
      {paper ? name : <Link to={`/accounting/accounts/${account.id}`} className="text-primary underline-offset-4 hover:underline">{name}</Link>}
    </span>
  )
}

function Total({ label, value, strong = false }: { label: LocalizedText; value: string; strong?: boolean }) {
  const paper = useContext(OnPaper)
  return (
    <tr className={cn('font-semibold', strong && !paper && 'bg-muted/60')}>
      <th scope="row" className="text-start"><Words text={label} /></th>
      <td className="text-end"><Amount value={value} /></td>
    </tr>
  )
}

/** A heading, its accounts and their total. */
function Lines({ title, lines, children }: { title: LocalizedText; lines: ReportLine[]; children?: ReactNode }) {
  const both = useBoth('accounting')
  return (
    <>
      <tr><th scope="colgroup" colSpan={2} className="text-start font-semibold"><Words text={title} /></th></tr>
      {lines.length === 0 && !children && <tr><td colSpan={2} className="text-muted-foreground"><Words text={both('reports.none')} /></td></tr>}
      {lines.map((line) => (
        <tr key={line.account.id}>
          <td><AccountName account={line.account} /></td>
          <td className="text-end"><Amount value={line.amount} /></td>
        </tr>
      ))}
      {children}
    </>
  )
}

function Remark({ good, text }: { good?: boolean; text: LocalizedText }) {
  const paper = useContext(OnPaper)
  const Icon = good ? CircleCheckIcon : TriangleAlertIcon
  return (
    <p className={cn('flex items-start gap-2 text-sm', paper ? 'pt-3' : 'border-t px-4 py-3', !paper && good !== undefined && (good ? 'text-success' : 'text-destructive'))}>
      {good !== undefined && <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />}
      <Words text={text} />
    </p>
  )
}

function TrialBalanceBody({ data }: { data: TrialBalance }) {
  const both = useBoth('accounting')
  const signed = (value: string, side: 'debit' | 'credit', wanted: 'debit' | 'credit') => value !== '0.00' && side === wanted && <Amount value={value} />
  return (
    <>
      <ReportTable
        label={both('reports.name.trial-balance')}
        head={[
          { text: both('fields.account') }, { text: both('fields.opening'), end: true }, { text: both('fields.debit'), end: true }, { text: both('fields.credit'), end: true },
          { text: join(both('fields.closing'), both('fields.debit')), end: true }, { text: join(both('fields.closing'), both('fields.credit')), end: true },
        ]}
      >
        {data.rows.map((row) => (
          <tr key={row.account.id}>
            <td><AccountName account={row.account} /></td>
            <td className="text-end"><Amount value={row.opening} />{row.opening !== '0.00' && <> <Words text={both(`fields.${row.opening_side}`)} /></>}</td>
            <td className="text-end">{row.debit !== '0.00' && <Amount value={row.debit} />}</td>
            <td className="text-end">{row.credit !== '0.00' && <Amount value={row.credit} />}</td>
            <td className="text-end">{signed(row.closing, row.closing_side, 'debit')}</td>
            <td className="text-end">{signed(row.closing, row.closing_side, 'credit')}</td>
          </tr>
        ))}
        <tr className="font-semibold">
          <th scope="row" colSpan={2} className="text-start"><Words text={both('reports.total')} /></th>
          {[data.movement_debit, data.movement_credit, data.total_debit, data.total_credit].map((value, index) => <td key={index} className="text-end"><Amount value={value} /></td>)}
        </tr>
      </ReportTable>
      <Remark good={data.balanced} text={both(data.balanced ? 'reports.balanced' : 'reports.unbalanced')} />
    </>
  )
}

const join = (a: LocalizedText, b: LocalizedText): LocalizedText => ({ en: `${a.en}, ${b.en.toLowerCase()}`, ar: `${a.ar}، ${b.ar}` })

function ProfitLossBody({ data }: { data: ProfitLoss }) {
  const both = useBoth('accounting')
  return (
    <>
      <ReportTable label={both('reports.name.profit-loss')} head={[{ text: both('fields.account') }, { text: both('fields.total'), end: true }]}>
        <Lines title={both('reports.revenue')} lines={data.revenue} />
        <Total label={both('reports.totalRevenue')} value={data.total_revenue} />
        <Lines title={both('reports.expenses')} lines={data.expenses} />
        <Total label={both('reports.totalExpenses')} value={data.total_expenses} />
        <Total strong label={both(data.profit.startsWith('-') ? 'reports.loss' : 'reports.profit')} value={data.profit} />
      </ReportTable>
      <Remark text={both('reports.noClientMoney')} />
    </>
  )
}

function BalanceSheetBody({ data }: { data: BalanceSheet }) {
  const both = useBoth('accounting')
  const paper = useContext(OnPaper)
  const { client_money: money } = data
  const head = [{ text: both('fields.account') }, { text: both('fields.total'), end: true }]
  return (
    <>
      <ReportTable label={both('reports.name.balance-sheet')} head={head}>
        <Lines title={both('reports.assets')} lines={data.assets} />
        <Total strong label={both('reports.totalAssets')} value={data.total_assets} />
        <Lines title={both('reports.liabilities')} lines={data.liabilities} />
        <Total label={both('reports.totalLiabilities')} value={data.total_liabilities} />
        <Lines title={both('reports.equity')} lines={data.equity}>
          {([['reports.earlierProfit', data.earlier_profit], ['reports.yearProfit', data.year_profit]] as const).map(([key, value]) => (
            <tr key={key}><td><Words text={both(key)} /></td><td className="text-end"><Amount value={value} /></td></tr>
          ))}
        </Lines>
        <Total label={both('reports.totalEquity')} value={data.total_equity} />
        <Total strong label={both('reports.totalBoth')} value={data.total_liabilities_equity} />
      </ReportTable>
      <div className={paper ? 'pt-6' : 'border-t-4 border-t-brand'}>
        <p className={paper ? 'print-funds' : 'bg-brand-soft px-4 py-3 text-sm'}><strong><Words text={both('reports.clientMoney')} /></strong> <Words text={both('reports.clientMoneyNote')} /></p>
        <ReportTable label={both('reports.clientMoney')} head={head}>
          <Lines title={both('reports.clientBank')} lines={money.bank} />
          <Lines title={both('reports.clientOwed')} lines={money.owed} />
        </ReportTable>
        <Remark good={money.matches} text={both(money.matches ? 'reports.clientMatches' : 'reports.clientDiffers')} />
      </div>
    </>
  )
}

function VatRows({ title, rows, net, vat }: { title: LocalizedText; rows: VatRow[]; net: string; vat: string }) {
  const both = useBoth('accounting')
  const format = useFormat()
  return (
    <>
      <tr><th scope="colgroup" colSpan={4} className="text-start font-semibold"><Words text={title} /></th></tr>
      {rows.length === 0 && <tr><td colSpan={4}><Words text={both('reports.none')} /></td></tr>}
      {rows.map((row) => (
        <tr key={`${row.category}-${row.rate}`}>
          <td><Words text={row.name} /></td>
          <td className="text-end"><Ref>{format.number(row.rate)}%</Ref></td>
          <td className="text-end"><Amount value={row.net} /></td>
          <td className="text-end"><Amount value={row.vat} /></td>
        </tr>
      ))}
      <tr className="font-semibold">
        <th scope="row" colSpan={2} className="text-start"><Words text={both('reports.total')} /></th>
        <td className="text-end"><Amount value={net} /></td>
        <td className="text-end"><Amount value={vat} /></td>
      </tr>
    </>
  )
}

function VatBody({ data }: { data: VatSummary }) {
  const both = useBoth('accounting')
  const paper = useContext(OnPaper)
  return (
    <>
      <ReportTable
        label={both('reports.name.vat')}
        head={[{ text: both('reports.category') }, { text: both('reports.rate'), end: true }, { text: both('reports.net'), end: true }, { text: both('reports.vat'), end: true }]}
      >
        <VatRows title={both('reports.output')} rows={data.output} net={data.output_net} vat={data.output_vat} />
        <VatRows title={both('reports.input')} rows={data.input} net={data.input_net} vat={data.input_vat} />
        <tr className={cn('font-semibold', !paper && 'bg-muted/60')}>
          <th scope="row" colSpan={3} className="text-start"><Words text={both('reports.netVat')} /></th>
          <td className="text-end"><Amount value={data.net_vat} /></td>
        </tr>
      </ReportTable>
      <Remark text={both('reports.vatNote')} />
    </>
  )
}

function ReconciliationBody({ data }: { data: Reconciliation }) {
  const both = useBoth('accounting')
  const { t } = useTranslation('accounting')
  const paper = useContext(OnPaper)
  return (
    <>
      <ReportTable
        label={both('reports.name.reconciliation')}
        head={[
          { text: both('reports.check') }, { text: both('reports.ledger'), end: true }, { text: both('reports.module'), end: true }, { text: both('reports.difference'), end: true },
          { text: both('reports.result') },
        ]}
      >
        {data.checks.map((check) => (
          <tr key={check.key}>
            <td><Words text={both(`reports.checks.${check.key}`)} /></td>
            {[check.ledger, check.module, check.difference].map((value, index) => <td key={index} className="text-end"><Amount value={value} /></td>)}
            <td>
              {paper
                ? <Words text={both(check.matches ? 'reports.matches' : 'reports.differs')} />
                : <StatusBadge tone={check.matches ? 'success' : 'danger'} icon={check.matches ? CircleCheckIcon : TriangleAlertIcon}>{t(check.matches ? 'reports.matches' : 'reports.differs')}</StatusBadge>}
            </td>
          </tr>
        ))}
      </ReportTable>
      <Remark text={both('reports.checksNote')} />
    </>
  )
}

export function ReportBody<N extends ReportName>({ name, data, paper = false }: { name: N; data: ReportData[N]; paper?: boolean }) {
  const body: Record<ReportName, () => ReactNode> = {
    'trial-balance': () => <TrialBalanceBody data={data as TrialBalance} />,
    'profit-loss': () => <ProfitLossBody data={data as ProfitLoss} />,
    'balance-sheet': () => <BalanceSheetBody data={data as BalanceSheet} />,
    vat: () => <VatBody data={data as VatSummary} />,
    reconciliation: () => <ReconciliationBody data={data as Reconciliation} />,
  }
  return <OnPaper value={paper}>{body[name]()}</OnPaper>
}
