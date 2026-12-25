import { useTranslation } from 'react-i18next'
import { DetailsList } from '@/components/common/details-list'
import { Widget } from '@/components/common/widget'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useFormat } from '@/lib/use-format'
import type { Client } from '../types'

export function DetailsTab({ client }: { client: Client }) {
  const { t } = useTranslation('clients')
  const format = useFormat()
  const { individual, company } = client
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Widget title={t(company ? 'form.companyDetails' : 'form.personalDetails')}>
        <DetailsList
          items={[
            { label: t('form.nameEn'), value: <bdi>{client.name.en}</bdi> },
            { label: t('form.nameAr'), value: <bdi lang="ar">{client.name.ar}</bdi> },
            ...(individual
              ? [
                  { label: t('form.nationality'), value: format.country(individual.nationality) },
                  { label: t('form.idType'), value: t(`idType.${individual.id_type}`) },
                  { label: t('form.idNumber'), value: individual.id_number, ltr: true },
                  { label: t('form.idExpiry'), value: format.date(individual.id_expires_on) },
                ]
              : []),
            ...(company
              ? [
                  { label: t('form.licenceNumber'), value: company.licence_number, ltr: true },
                  { label: t('form.licenceAuthority'), value: t(`authority.${company.licence_authority}`) },
                  { label: t('form.licenceExpiry'), value: format.date(company.licence_expires_on) },
                  { label: t('form.trn'), value: company.trn, ltr: true },
                  { label: t('form.signatory'), value: format.text(company.signatory) },
                ]
              : []),
          ]}
        />
      </Widget>
      <Widget title={t('form.contactDetails')}>
        <DetailsList
          items={[
            { label: t('form.phone'), value: <a className="underline-offset-4 hover:underline" href={`tel:${client.phone.replaceAll(' ', '')}`}>{client.phone}</a>, ltr: true },
            { label: t('form.email'), value: <a className="underline-offset-4 hover:underline" href={`mailto:${client.email}`}>{client.email}</a>, ltr: true },
            { label: t('form.address'), value: <bdi>{format.text(client.address)}</bdi>, wide: true },
            { label: t('form.preferredLanguage'), value: t(`language.${client.preferred_language}`) },
            { label: t('form.source'), value: t(`source.${client.source}`) },
            { label: t('list.consultant'), value: format.text(client.consultant.name) },
            { label: t('list.createdOn'), value: format.date(client.created_on) },
          ]}
        />
      </Widget>
      {company && (
        <Widget title={t('form.owners')} className="lg:col-span-2">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="ps-4">{t('form.ownerName')}</TableHead>
                <TableHead className="pe-4 text-end">{t('form.percent')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {company.owners.map((owner, index) => (
                <TableRow key={index}>
                  <TableCell className="ps-4 whitespace-normal">{format.text(owner.name)}</TableCell>
                  <TableCell className="pe-4 text-end tabular-nums"><bdi dir="ltr">{format.number(owner.percent)}%</bdi></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Widget>
      )}
    </div>
  )
}
