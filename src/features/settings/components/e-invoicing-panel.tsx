import { zodResolver } from '@hookform/resolvers/zod'
import { ExternalLinkIcon, PencilIcon } from 'lucide-react'
import { useState } from 'react'
import { FormProvider, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { DetailsList } from '@/components/common/details-list'
import { TextField } from '@/components/common/fields'
import { FormDialog } from '@/components/common/form-dialog'
import { Note } from '@/components/common/note'
import { Notice } from '@/components/common/notice'
import { QueryView } from '@/components/common/states'
import { RowsSkeleton, Widget } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useCan } from '@/features/auth/hooks'
import { useFormSubmit } from '@/lib/use-form-submit'
import { useFormat } from '@/lib/use-format'
import { message, optionalDate, requiredText, text } from '@/lib/validation'
import { useEInvoicingSettings, useSaveEInvoicing } from '../hooks'
import type { EInvoicingSettings } from '../types'

const MINISTRY = 'https://mof.gov.ae/en/about-us/initiatives/einvoicing/'

export function EInvoicingPanel() {
  const { t } = useTranslation('settings')
  const format = useFormat()
  const can = useCan()
  const [editing, setEditing] = useState(false)
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <Notice tone="info" title={t('eInvoicing.notice')}><p className="text-muted-foreground">{t('eInvoicing.noticeText')}</p></Notice>
      <QueryView query={useEInvoicingSettings()} skeleton={<RowsSkeleton />}>
        {(settings) => (
          <>
            <Widget
              title={t('eInvoicing.firm')}
              action={can('settings.manage') && <Button variant="outline" onClick={() => setEditing(true)}><PencilIcon />{t('eInvoicing.edit')}</Button>}
            >
              <DetailsList
                items={[
                  { label: t('eInvoicing.provider'), value: settings.provider ? <bdi>{settings.provider}</bdi> : t('eInvoicing.notSet') },
                  { label: t('eInvoicing.number'), value: settings.participant_id || t('eInvoicing.notSet'), ltr: settings.participant_id !== '' },
                  { label: t('eInvoicing.starts'), value: settings.starts_on ? format.date(settings.starts_on) : t('eInvoicing.notSet') },
                  { label: t('eInvoicing.days'), value: format.number(settings.send_within_days) },
                ]}
              />
            </Widget>
            <Note>{t('eInvoicing.limit')}</Note>
            <Note>{t('eInvoicing.changes')}</Note>
            <OfficialDates dates={settings.official_dates} />
            {editing && <EInvoicingDialog settings={settings} onClose={() => setEditing(false)} />}
          </>
        )}
      </QueryView>
    </div>
  )
}

function OfficialDates({ dates }: { dates: EInvoicingSettings['official_dates'] }) {
  const { t } = useTranslation('settings')
  const format = useFormat()
  return (
    <Widget title={t('eInvoicing.dates')} description={t('eInvoicing.datesText')}>
      <Table className="cards-on-mobile" aria-label={t('eInvoicing.dates')}>
        <TableHeader>
          <TableRow>
            <TableHead scope="col" className="ps-4">{t('eInvoicing.revenue')}</TableHead>
            <TableHead scope="col">{t('eInvoicing.appoint')}</TableHead>
            <TableHead scope="col" className="pe-4">{t('eInvoicing.required')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {dates.map((row) => (
            <TableRow key={row.size}>
              <TableCell className="ps-4 font-medium whitespace-normal">{t(`eInvoicing.size.${row.size}`)}</TableCell>
              <TableCell data-label={t('eInvoicing.appoint')}>{format.date(row.appoint_by)}</TableCell>
              <TableCell data-label={t('eInvoicing.required')} className="pe-4">{format.date(row.required_from)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <p className="border-t px-4 py-3 text-sm">
        <a href={MINISTRY} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-primary underline-offset-4 hover:underline">
          {t('eInvoicing.source')}<ExternalLinkIcon aria-hidden className="size-3.5 rtl:-scale-x-100" />
        </a>
      </p>
    </Widget>
  )
}

/** The provider and the number are needed as soon as there is a first day. */
const schema = z
  .object({
    provider: text,
    participant_id: text.refine((v) => !v || /^\d{10}$/.test(v), message('tenDigits')),
    starts_on: optionalDate,
    send_within_days: requiredText.refine((v) => !v || /^[1-9]\d?$/.test(v), message('wholeNumber')),
  })
  .refine((v) => !v.starts_on || v.provider, { path: ['provider'], error: message('required'), when: () => true })
  .refine((v) => !v.starts_on || v.participant_id, { path: ['participant_id'], error: message('required'), when: () => true })

function EInvoicingDialog({ settings, onClose }: { settings: EInvoicingSettings; onClose: () => void }) {
  const { t } = useTranslation('settings')
  const save = useSaveEInvoicing()
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      provider: settings.provider, participant_id: settings.participant_id, starts_on: settings.starts_on ?? '', send_within_days: String(settings.send_within_days),
    },
  })
  const dialog = useFormSubmit(form, async (values) => {
    await save.mutateAsync(values)
    toast.success(t('eInvoicing.saved'))
  }, onClose)
  return (
    <FormProvider {...form}>
      <FormDialog title={t('eInvoicing.edit')} submit={t('eInvoicing.save')} {...dialog} onClose={onClose}>
        <TextField name="provider" label={t('eInvoicing.provider')} hint={t('eInvoicing.providerHint')} optional />
        <TextField name="participant_id" label={t('eInvoicing.number')} hint={t('eInvoicing.numberHint')} script="code" inputMode="numeric" optional />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField name="starts_on" label={t('eInvoicing.starts')} hint={t('eInvoicing.startsHint')} type="date" script="code" optional />
          <TextField name="send_within_days" label={t('eInvoicing.days')} hint={t('eInvoicing.daysHint')} script="code" inputMode="numeric" />
        </div>
      </FormDialog>
    </FormProvider>
  )
}
