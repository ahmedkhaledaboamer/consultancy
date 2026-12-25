import { CircleCheckIcon, CircleXIcon, PencilIcon, ReceiptTextIcon, SendIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { ActionDialog } from '@/components/common/action-dialog'
import { DetailsList } from '@/components/common/details-list'
import { MatterLink } from '@/components/common/matter-link'
import { Money, Ref } from '@/components/common/money'
import { QueryView } from '@/components/common/states'
import { RowsSkeleton, Widget } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { useFormat } from '@/lib/use-format'
import { QuotationStatusBadge } from '../components/badges'
import { LinesTable } from '../components/lines-table'
import { TotalsList } from '../components/totals'
import { useConvertQuotation, useDecideQuotation, useQuotation, useSendQuotation } from '../hooks'
import type { Quotation } from '../types'

export function QuotationPage() {
  const id = useParams().id!
  return (
    <QueryView page query={useQuotation(id)} skeleton={<RowsSkeleton />}>
      {(quotation) => <QuotationView key={quotation.id} quotation={quotation} />}
    </QueryView>
  )
}

type Step = 'send' | 'accept' | 'decline' | 'convert'

function QuotationView({ quotation }: { quotation: Quotation }) {
  const { t } = useTranslation(['billing', 'common'])
  const format = useFormat()
  const navigate = useNavigate()
  const [step, setStep] = useState<Step>()
  const send = useSendQuotation(quotation.id)
  const decide = useDecideQuotation(quotation.id)
  const convert = useConvertQuotation(quotation.id)
  const { can } = quotation
  const run: Record<Step, () => Promise<unknown>> = {
    send: async () => {
      await send.mutateAsync()
      toast.success(t('quotation.sent'))
    },
    accept: async () => {
      await decide.mutateAsync('accepted')
      toast.success(t('quotation.accepted'))
    },
    decline: async () => {
      await decide.mutateAsync('declined')
      toast.success(t('quotation.declined'))
    },
    convert: async () => {
      const invoice = await convert.mutateAsync()
      toast.success(t('quotation.converted'))
      void navigate(`/billing/invoices/${invoice.id}`)
    },
  }
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <header className="grid gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm text-muted-foreground">{t('quotation.one')} <Ref>{quotation.id}</Ref></p>
            <h1 className="text-2xl font-semibold text-balance">{quotation.title ? format.text(quotation.title) : <Ref>{quotation.id}</Ref>}</h1>
          </div>
          <div className="flex flex-wrap gap-2">
            {can.edit && <Button asChild variant="outline"><Link to={`/billing/quotations/${quotation.id}/edit`}><PencilIcon />{t('common:actions.edit')}</Link></Button>}
            {can.send && <Button onClick={() => setStep('send')}><SendIcon className="rtl:-scale-x-100" />{t('quotation.send')}</Button>}
            {can.decide && (
              <>
                <Button variant="outline" onClick={() => setStep('decline')}><CircleXIcon />{t('quotation.decline')}</Button>
                <Button onClick={() => setStep('accept')}><CircleCheckIcon />{t('quotation.accept')}</Button>
              </>
            )}
            {can.convert && <Button onClick={() => setStep('convert')}><ReceiptTextIcon />{t('quotation.convert')}</Button>}
          </div>
        </div>
        <div><QuotationStatusBadge status={quotation.status} /></div>
      </header>
      <div className="grid items-start gap-4 lg:gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <Widget title={t('invoice.lines')}>
          <LinesTable lines={quotation.lines} />
          <div className="border-t p-4"><TotalsList totals={quotation.totals} /></div>
        </Widget>
        <Widget title={t('invoice.details')}>
          <DetailsList
            items={[
              { label: t('fields.client'), value: <Link to={`/clients/${quotation.client.id}`} className="text-primary underline-offset-4 hover:underline">{format.text(quotation.client.name)}</Link>, wide: true },
              { label: t('fields.matter'), value: <MatterLink matter={quotation.matter} />, wide: true },
              { label: t('fields.created'), value: format.date(quotation.created_on) },
              { label: t('fields.validUntil'), value: format.date(quotation.valid_until) },
              { label: t('fields.createdBy'), value: format.text(quotation.created_by.name) },
              ...(quotation.sent_at ? [{ label: t('quotation.sentOn'), value: format.date(quotation.sent_at) }] : []),
              ...(quotation.accepted_at ? [{ label: t('quotation.acceptedOn'), value: format.date(quotation.accepted_at) }] : []),
              ...(quotation.invoice_id
                ? [{ label: t('fields.invoice'), value: <Link to={`/billing/invoices/${quotation.invoice_id}`} className="text-primary underline-offset-4 hover:underline"><Ref>{quotation.invoice_id}</Ref></Link> }]
                : []),
              ...(format.text(quotation.notes) ? [{ label: t('fields.notes'), value: <bdi>{format.text(quotation.notes)}</bdi>, wide: true }] : []),
            ]}
          />
        </Widget>
      </div>
      {step && (
        <ActionDialog
          title={t(`quotation.${step}Title`)}
          description={t(`quotation.${step}Description`)}
          confirm={t(`quotation.${step}`)}
          facts={[
            { label: t('fields.client'), value: format.text(quotation.client.name) },
            { label: t('fields.total'), value: <Money value={quotation.total} /> },
          ]}
          onConfirm={run[step]}
          onClose={() => setStep(undefined)}
        />
      )}
    </div>
  )
}
