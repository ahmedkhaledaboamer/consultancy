import { FileCheckIcon, FileTextIcon, PencilIcon, PrinterIcon, SendIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { DetailsList } from '@/components/common/details-list'
import { MatterLink } from '@/components/common/matter-link'
import { Ref } from '@/components/common/money'
import { Note } from '@/components/common/note'
import { Notice } from '@/components/common/notice'
import { QueryView } from '@/components/common/states'
import { StatusBadge } from '@/components/common/status-badge'
import { RowsSkeleton, Widget } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { useCan } from '@/features/auth/hooks'
import { EInvoiceBadge } from '@/features/billing/components/badges'
import { TotalsList } from '@/features/billing/components/totals'
import { useFormat } from '@/lib/use-format'
import { AnswerDialog, SentDialog } from '../components/e-invoice-dialogs'
import { NotConnected } from '../components/e-invoices-panel'
import { SentLines } from '../components/sent-lines'
import { useEInvoice } from '../hooks'
import type { EInvoice, EInvoiceSide, MissingDetail } from '../types'

export function EInvoicePage() {
  const id = useParams().id!
  return (
    <QueryView page query={useEInvoice(id)} skeleton={<RowsSkeleton />}>
      {(paper) => <EInvoiceView key={paper.id} paper={paper} />}
    </QueryView>
  )
}

/** The invoice has a page of its own, a credit note only its print view. */
const paperUrl = ({ id, kind }: EInvoice) => (kind === 'invoice' ? `/billing/invoices/${id}` : `/billing/credit-notes/${id}`)
const printUrl = ({ id, kind }: EInvoice) => (kind === 'invoice' ? `/billing/invoices/${id}/print` : `/billing/credit-notes/${id}`)

function EInvoiceView({ paper }: { paper: EInvoice }) {
  const { t } = useTranslation(['einvoicing', 'billing'])
  const format = useFormat()
  const [dialog, setDialog] = useState<'send' | 'answer'>()
  const close = () => setDialog(undefined)
  const { can, status } = paper
  const answered = paper.attempts[0]?.answer != null
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <header className="grid gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm text-muted-foreground">{t(`one.${paper.kind}`)}</p>
            <h1 className="text-2xl font-semibold"><Ref>{paper.id}</Ref></h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline"><Link to={paperUrl(paper)}><FileTextIcon />{t(paper.kind === 'invoice' ? 'actions.openInvoice' : 'actions.openCreditNote')}</Link></Button>
            {can.answer && (
              <Button variant={status === 'pending' ? 'default' : 'outline'} onClick={() => setDialog('answer')}><FileCheckIcon />{t(answered ? 'actions.correct' : 'actions.answer')}</Button>
            )}
            {can.send && <Button onClick={() => setDialog('send')}><SendIcon className="rtl:-scale-x-100" />{t('actions.send')}</Button>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
          <EInvoiceBadge status={status} />
          {paper.late && <StatusBadge tone="danger">{t('list.late')}</StatusBadge>}
          <span>{format.text(paper.client.name)}</span>
        </div>
      </header>
      {!paper.exemption && <NotConnected />}
      <Situation paper={paper} />
      {paper.exemption ? <Document paper={paper} /> : (
        <div className="grid items-start gap-4 lg:gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
          <div className="grid min-w-0 gap-4 lg:gap-6">
            <Attempts paper={paper} />
            <Widget title={t('lines.title')} description={t('lines.note')}>
              <SentLines lines={paper.lines} />
              <div className="border-t p-4"><TotalsList totals={paper.totals} /></div>
            </Widget>
          </div>
          <div className="grid min-w-0 gap-4 lg:gap-6">
            <Document paper={paper} />
            <Side title={t('seller')} side={paper.seller} licence={paper.seller.licence} />
            <Side title={t('buyer')} side={paper.buyer} />
          </div>
        </div>
      )}
      {dialog === 'send' && <SentDialog paper={paper} onClose={close} />}
      {dialog === 'answer' && <AnswerDialog paper={paper} onClose={close} />}
    </div>
  )
}

/** Where it stands, and what still has to be done before it can be sent. */
function Situation({ paper }: { paper: EInvoice }) {
  const { t } = useTranslation('einvoicing')
  const format = useFormat()
  const can = useCan()
  const { status, exemption, corrects } = paper
  const last = paper.attempts[0]
  const open = status === 'not_sent' || status === 'rejected'
  if (exemption) return <Note>{t(`state.${exemption}`)}</Note>
  return (
    <div className="grid gap-3">
      {status === 'rejected' && last?.answer && (
        <Notice tone="danger" title={t('state.rejected', { date: format.date(last.answer.answered_on) })}>
          {last.answer.reason && <p><bdi>{format.text(last.answer.reason)}</bdi></p>}
        </Notice>
      )}
      {open && paper.send_by && <Note tone={paper.late ? 'warning' : 'info'}>{t(paper.late ? 'state.late' : 'state.not_sent', { date: format.date(paper.send_by) })}</Note>}
      {status === 'pending' && last && <Note>{t('state.pending', { date: format.date(last.sent_on) })}</Note>}
      {status === 'accepted' && last?.answer && <Note tone="locked">{t('state.accepted', { date: format.date(last.answer.answered_on) })}</Note>}
      {open && corrects && !corrects.accepted && (
        <Notice
          tone="warning"
          title={t('state.invoiceFirst')}
          action={<Button asChild variant="outline" size="sm"><Link to={`/billing/e-invoices/${corrects.invoice_id}`}><Ref>{corrects.invoice_id}</Ref></Link></Button>}
        />
      )}
      {open && paper.missing.length > 0 && <Missing paper={paper} />}
      {status !== 'accepted' && !paper.buyer.on_network && (
        <Notice
          tone="info"
          title={t(paper.buyer.country === 'AE' ? 'pdf.offNetwork' : 'pdf.abroad')}
          action={<Button asChild variant="outline" size="sm"><Link to={printUrl(paper)}><PrinterIcon />{t('pdf.open')}</Link></Button>}
        />
      )}
      {open && paper.seller.placeholder && (
        <Notice
          tone="warning"
          title={t('placeholder')}
          action={can('settings.manage') && <Button asChild variant="outline" size="sm"><Link to="/settings/firm/edit"><PencilIcon />{t('missing.editSeller')}</Link></Button>}
        />
      )}
    </div>
  )
}

function Missing({ paper }: { paper: EInvoice }) {
  const { t } = useTranslation('einvoicing')
  const can = useCan()
  const separator = t('missing.separator')
  const sides = (['seller', 'buyer'] as const)
    .map((side) => ({ side, fields: paper.missing.filter((detail: MissingDetail) => detail.side === side).map(({ field }) => t(`missing.${field}`)) }))
    .filter(({ fields }) => fields.length > 0)
  const links = { seller: { to: '/settings/firm/edit', allowed: can('settings.manage') }, buyer: { to: `/clients/${paper.client.id}/edit`, allowed: can('clients.manage') } }
  return (
    <Notice
      tone="warning"
      title={t('missing.title')}
      action={sides.filter(({ side }) => links[side].allowed).map(({ side }) => (
        <Button key={side} asChild variant="outline" size="sm"><Link to={links[side].to}><PencilIcon />{t(side === 'buyer' ? 'missing.editBuyer' : 'missing.editSeller')}</Link></Button>
      ))}
    >
      <ul>
        {sides.map(({ side, fields }) => <li key={side}>{t(`missing.${side}`)}: {fields.join(separator)}</li>)}
      </ul>
      {sides.some(({ side }) => !links[side].allowed) && <p>{t('missing.ask')}</p>}
    </Notice>
  )
}

function Attempts({ paper }: { paper: EInvoice }) {
  const { t } = useTranslation('einvoicing')
  const format = useFormat()
  return (
    <Widget title={t('attempts.title')}>
      {paper.attempts.length === 0 ? (
        <p className="px-4 pb-4 text-sm text-muted-foreground">{t('attempts.none')}</p>
      ) : (
        <ol className="divide-y border-t text-sm">
          {paper.attempts.map((attempt) => (
            <li key={attempt.at} className="grid gap-3 px-4 py-3 sm:grid-cols-2">
              <Step title={t('attempts.sent', { date: format.date(attempt.sent_on) })} by={t('attempts.by', { name: format.text(attempt.by.name), at: format.dateTimeFull(attempt.at) })}>
                {t('fields.reference')}: <Ref>{attempt.reference}</Ref>
              </Step>
              {attempt.answer ? (
                <Step
                  title={t(`attempts.${attempt.answer.outcome}`, { date: format.date(attempt.answer.answered_on) })}
                  by={t('attempts.by', { name: format.text(attempt.answer.by.name), at: format.dateTimeFull(attempt.answer.at) })}
                >
                  {attempt.answer.reason && <bdi>{format.text(attempt.answer.reason)}</bdi>}
                </Step>
              ) : <p className="text-muted-foreground">{t('attempts.waiting')}</p>}
            </li>
          ))}
        </ol>
      )}
    </Widget>
  )
}

const Step = ({ title, by, children }: { title: string; by: string; children?: ReactNode }) => (
  <div>
    <p className="font-medium">{title}</p>
    {children && <p>{children}</p>}
    <p className="text-muted-foreground">{by}</p>
  </div>
)

function Document({ paper }: { paper: EInvoice }) {
  const { t } = useTranslation(['einvoicing', 'billing'])
  const format = useFormat()
  const { corrects, exemption } = paper
  return (
    <Widget title={t('document')}>
      <DetailsList
        items={[
          { label: t('fields.kind'), value: t(`kind.${paper.kind}`) },
          { label: t('fields.issued'), value: format.date(paper.issued_on) },
          ...(paper.supply_date ? [{ label: t('fields.supply'), value: format.date(paper.supply_date) }] : []),
          ...(paper.due_on ? [{ label: t('fields.due'), value: format.date(paper.due_on) }] : []),
          { label: t('fields.payment'), value: t(`billing:method.${paper.payment_means}`) },
          ...(corrects ? [
            { label: t('fields.corrects'), value: <Link to={`/billing/e-invoices/${corrects.invoice_id}`} className="text-primary underline-offset-4 hover:underline"><Ref>{corrects.invoice_id}</Ref></Link> },
            { label: t('fields.occurred'), value: format.date(corrects.occurred_on) },
            { label: t('fields.correction'), value: t(`billing:credit.kind.${corrects.kind}`), wide: true },
          ] : []),
          ...(!exemption && paper.marks.length > 0 ? [{ label: t('fields.marks'), value: <ul>{paper.marks.map((mark) => <li key={mark}>{t(`marks.${mark}`)}</li>)}</ul>, wide: true }] : []),
          { label: t('fields.matter'), value: <MatterLink matter={paper.matter} />, wide: true },
          ...(exemption ? [] : [{ label: t('fields.provider'), value: <bdi>{paper.provider}</bdi>, wide: true }]),
        ]}
      />
    </Widget>
  )
}

function Side({ title, side, licence }: { title: string; side: EInvoiceSide; licence?: string }) {
  const { t } = useTranslation('einvoicing')
  const format = useFormat()
  return (
    <Widget title={title}>
      <DetailsList
        items={[
          { label: t('fields.name'), value: format.text(side.name), wide: true },
          { label: t('fields.electronicAddress'), value: side.electronic_address, ltr: true },
          { label: t('fields.trn'), value: side.trn, ltr: true },
          ...(licence ? [{ label: t('fields.licence'), value: licence, ltr: true, wide: true }] : []),
          { label: t('fields.address'), value: format.text(side.address) && <bdi>{format.text(side.address)}</bdi>, wide: true },
          { label: t('fields.city'), value: format.text(side.city) },
          { label: t('fields.subdivision'), value: format.text(side.subdivision) },
          { label: t('fields.country'), value: format.country(side.country) },
        ]}
      />
    </Widget>
  )
}
