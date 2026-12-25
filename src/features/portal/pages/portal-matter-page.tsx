import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { DetailsList } from '@/components/common/details-list'
import { Money, Ref } from '@/components/common/money'
import { QueryView } from '@/components/common/states'
import { RowsSkeleton, Widget } from '@/components/common/widget'
import { useFormat } from '@/lib/use-format'
import { DocumentRows, HearingRows, InvoiceRows, PortalMatterBadge } from '../components/portal-parts'
import { usePortalMatter } from '../hooks'

export function PortalMatterPage() {
  const { t } = useTranslation(['portal', 'matters'])
  const format = useFormat()
  const query = usePortalMatter(useParams().id!)
  return (
    <QueryView page query={query} skeleton={<RowsSkeleton />}>
      {(matter) => (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
          <header>
            <p className="text-sm text-muted-foreground"><Link to="/portal/matters" className="underline underline-offset-4">{t('nav.matters')}</Link> · <Ref>{matter.id}</Ref></p>
            <h1 className="text-2xl font-semibold text-balance">{format.text(matter.title)}</h1>
            <p className="mt-1.5"><PortalMatterBadge status={matter.status} /></p>
          </header>
          <section className="rounded-lg border bg-card pt-4">
            <DetailsList
              items={[
                { label: t('matters.consultant'), value: format.text(matter.consultant) },
                { label: t('matters.opened'), value: format.date(matter.opened_on) },
                ...(matter.type ? [{ label: t('matters.type'), value: t(`matters:type.${matter.type}`) }] : []),
                ...(matter.held === '0.00' ? [] : [{ label: t('home.held'), value: <Money value={matter.held} /> }]),
              ]}
            />
          </section>
          <Widget title={t('matters.hearings')}><HearingRows hearings={matter.hearings} /></Widget>
          <Widget title={t('matters.documents')}><DocumentRows documents={matter.documents} showMatter={false} /></Widget>
          <Widget title={t('matters.invoices')}><InvoiceRows invoices={matter.invoices} /></Widget>
        </div>
      )}
    </QueryView>
  )
}
