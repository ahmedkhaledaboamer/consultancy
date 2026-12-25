import { useTranslation } from 'react-i18next'
import { DetailsList, type Detail } from '@/components/common/details-list'
import { useFormat } from '@/lib/use-format'
import { TYPE_FIELDS, type OptionField } from '../fields'
import type { FeeAgreement, Matter } from '../types'

/** Title, type and the details that belong to the type. */
export function MatterDetails({ matter }: { matter: Matter }) {
  const { t } = useTranslation('matters')
  const format = useFormat()
  const fields = matter.type ? TYPE_FIELDS[matter.type] : []
  const items: Detail[] = [
    { label: t('list.type'), value: matter.type && t(`type.${matter.type}`) },
    ...fields.map(({ name, kind }): Detail => {
      const value = matter.details[name]
      const label = t(`fields.${name}`)
      if (!value) return { label, value: null }
      switch (kind) {
        case 'option':
          return { label, value: t(`options.${name as OptionField}.${value}` as never) }
        case 'money':
          return { label, value: format.money(value) }
        case 'date':
          return { label, value: format.date(value) }
        case 'reference':
          return { label, value, ltr: true }
        default:
          return { label, value: <bdi>{value}</bdi> }
      }
    }),
    { label: t('list.openedOn'), value: format.date(matter.opened_on) },
    { label: t('fields.description'), value: format.text(matter.description) && <bdi>{format.text(matter.description)}</bdi>, wide: true },
  ]
  return <DetailsList items={items} />
}

export function FeeDetails({ fee }: { fee: FeeAgreement }) {
  const { t } = useTranslation('matters')
  const format = useFormat()
  const items: Detail[] = [{ label: t('fee.type'), value: t(`fee.types.${fee.type}`) }]
  if (fee.type === 'hourly') {
    items.push(
      { label: t('fee.hourly_rate'), value: format.money(fee.hourly_rate) },
      { label: t('fee.cap'), value: fee.cap ? format.money(fee.cap) : t('fee.noCap') },
    )
  } else if (fee.type === 'fixed') {
    items.push({ label: t('fee.amount'), value: format.money(fee.amount) })
  } else if (fee.type === 'retainer') {
    items.push(
      { label: t('fee.monthly_amount'), value: format.money(fee.monthly_amount) },
      { label: t('fee.hours_included'), value: format.number(fee.hours_included) },
    )
  } else {
    items.push({ label: t('fee.total'), value: format.money(fee.total) })
  }
  return (
    <>
      <DetailsList items={items} />
      {fee.type === 'milestone' && (
        <ol className="divide-y border-t text-sm">
          {fee.milestones.map((milestone, index) => (
            <li key={index} className="flex justify-between gap-4 px-4 py-2.5">
              <bdi>{format.text(milestone.title)}</bdi>
              <span className="shrink-0 tabular-nums">{format.money(milestone.amount)}</span>
            </li>
          ))}
        </ol>
      )}
      <p className="border-t px-4 py-2.5 text-sm text-muted-foreground">{t('fee.vatNote')}</p>
    </>
  )
}

export function TeamDetails({ matter }: { matter: Matter }) {
  const { t } = useTranslation('matters')
  const format = useFormat()
  return (
    <DetailsList
      items={[
        { label: t('list.lead'), value: format.text(matter.lead.name) },
        { label: t('team.members'), value: matter.team.map((member) => format.text(member.name)).join(format.isRtl ? '، ' : ', ') },
        { label: t('team.access'), value: t(matter.confidential ? 'team.confidentialOn' : 'team.confidentialOff'), wide: true },
      ]}
    />
  )
}
