import { zodResolver } from '@hookform/resolvers/zod'
import { ExternalLinkIcon, PencilIcon, SendIcon, Trash2Icon, Undo2Icon } from 'lucide-react'
import { useState } from 'react'
import { FormProvider, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'
import { ActionDialog } from '@/components/common/action-dialog'
import { DetailsList } from '@/components/common/details-list'
import { TextAreaField, TextField } from '@/components/common/fields'
import { FormDialog } from '@/components/common/form-dialog'
import { Money, Ref } from '@/components/common/money'
import { Note } from '@/components/common/note'
import { QueryView } from '@/components/common/states'
import { RowsSkeleton, Widget } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { dubaiToday } from '@/lib/today'
import { useFormSubmit } from '@/lib/use-form-submit'
import { useFormat } from '@/lib/use-format'
import { reason, requiredDate } from '@/lib/validation'
import { EntryStatusBadge } from '../components/badges'
import { useEntry, usePostEntry, useRemoveEntry, useReverseEntry } from '../hooks'
import type { JournalEntry } from '../types'

export function EntryPage() {
  const id = useParams().id!
  return <QueryView page query={useEntry(id)} skeleton={<RowsSkeleton />}>{(entry) => <Entry key={entry.id} entry={entry} />}</QueryView>
}

function Entry({ entry }: { entry: JournalEntry }) {
  const { t } = useTranslation(['accounting', 'common'])
  const format = useFormat()
  const navigate = useNavigate()
  const [step, setStep] = useState<'post' | 'remove' | 'reverse'>()
  const post = usePostEntry(entry.id)
  const remove = useRemoveEntry()
  const { can } = entry
  const link = (id: string, text: string) => <Link to={`/accounting/entries/${id}`} className="text-primary underline-offset-4 hover:underline">{text}</Link>
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground"><Link to="/accounting?tab=journal" className="underline underline-offset-4">{t('tabs.journal')}</Link> · <Ref>{entry.id}</Ref></p>
          <h1 className="text-2xl font-semibold text-balance"><bdi>{format.text(entry.description)}</bdi></h1>
          <p className="mt-1.5"><EntryStatusBadge status={entry.status} /></p>
        </div>
        <div className="flex flex-wrap gap-2">
          {can.edit && <Button asChild variant="outline"><Link to={`/accounting/entries/${entry.id}/edit`}><PencilIcon />{t('common:actions.edit')}</Link></Button>}
          {can.remove && <Button variant="outline" onClick={() => setStep('remove')}><Trash2Icon />{t('journal.removeDraft')}</Button>}
          {can.reverse && <Button variant="outline" onClick={() => setStep('reverse')}><Undo2Icon />{t('journal.reverse')}</Button>}
          {can.post && <Button onClick={() => setStep('post')}><SendIcon className="rtl:-scale-x-100" />{t('journal.post')}</Button>}
          {entry.source_url && entry.source !== 'manual' && <Button asChild variant="outline"><Link to={entry.source_url}><ExternalLinkIcon />{t('journal.openSource')}</Link></Button>}
        </div>
      </header>
      {entry.source !== 'manual' ? <Note tone="locked">{t('journal.automaticNote')}</Note> : entry.status !== 'draft' && <Note tone="locked">{t('journal.locked')}</Note>}
      <Widget title={t('journal.linesTitle')}>
        <div className="border-t">
          <Table aria-label={t('journal.linesTitle')} className="cards-on-mobile">
            <TableHeader>
              <TableRow>
                <TableHead scope="col" className="ps-4">{t('fields.account')}</TableHead>
                <TableHead scope="col">{t('fields.note')}</TableHead>
                <TableHead scope="col" className="text-end">{t('fields.debit')}</TableHead>
                <TableHead scope="col" className="pe-4 text-end">{t('fields.credit')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {entry.lines.map((line, index) => (
                <TableRow key={index}>
                  <TableCell data-label={t('fields.account')} className="ps-4 whitespace-normal">
                    <span className="text-muted-foreground"><Ref>{line.account.code}</Ref></span>{' '}
                    <Link to={`/accounting/accounts/${line.account.id}`} className="text-primary underline-offset-4 hover:underline">{format.text(line.account.name)}</Link>
                  </TableCell>
                  <TableCell data-label={t('fields.note')} className="whitespace-normal"><bdi>{format.text(line.note) || '—'}</bdi></TableCell>
                  <TableCell data-label={t('fields.debit')} className="text-end">{line.debit ? <Money value={line.debit} /> : '—'}</TableCell>
                  <TableCell data-label={t('fields.credit')} className="pe-4 text-end">{line.credit ? <Money value={line.credit} /> : '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <dl className="flex flex-wrap justify-end gap-x-6 gap-y-1 border-t px-4 py-3 text-sm font-semibold">
            <div className="flex gap-2"><dt>{t('journal.totalDebit')}</dt><dd><Money value={entry.total_debit} /></dd></div>
            <div className="flex gap-2"><dt>{t('journal.totalCredit')}</dt><dd><Money value={entry.total_credit} /></dd></div>
            {entry.difference !== '0.00' && <div className="flex gap-2 text-destructive"><dt>{t('journal.difference')}</dt><dd><Money value={entry.difference} /></dd></div>}
          </dl>
        </div>
      </Widget>
      <Widget title={t('journal.details')}>
        <DetailsList
          items={[
            { label: t('fields.date'), value: format.date(entry.date) },
            { label: t('fields.source'), value: t(`source.${entry.source}`) },
            { label: t('fields.reference'), value: entry.reference, ltr: true },
            ...(entry.created_by && entry.created_at ? [{ label: t('fields.createdBy'), value: `${format.text(entry.created_by.name)} · ${format.dateTimeFull(entry.created_at)}` }] : []),
            ...(entry.posted_by && entry.posted_at ? [{ label: t('fields.postedBy'), value: `${format.text(entry.posted_by.name)} · ${format.dateTimeFull(entry.posted_at)}` }] : []),
            ...(entry.reverses ? [{ label: t('journal.reverse'), value: link(entry.reverses, t('journal.reversesEntry', { id: `\u2066${entry.reverses}\u2069` })) }] : []),
            ...(entry.reversed_by ? [{ label: t('status.reversed'), value: link(entry.reversed_by, t('journal.reversedBy', { id: `\u2066${entry.reversed_by}\u2069` })) }] : []),
          ]}
        />
      </Widget>
      {step === 'post' && (
        <ActionDialog
          title={t('journal.postTitle')}
          description={t('journal.postText')}
          confirm={t('journal.post')}
          facts={[
            { label: t('fields.date'), value: format.date(entry.date) },
            { label: t('journal.totalDebit'), value: <Money value={entry.total_debit} /> },
            { label: t('journal.totalCredit'), value: <Money value={entry.total_credit} /> },
          ]}
          onConfirm={async () => {
            await post.mutateAsync()
            toast.success(t('journal.posted'))
          }}
          onClose={() => setStep(undefined)}
        />
      )}
      {step === 'remove' && (
        <ActionDialog
          title={t('journal.removeTitle')}
          description={t('journal.removeText')}
          confirm={t('journal.removeDraft')}
          destructive
          onConfirm={async () => {
            // Leave first, or this page would ask for an entry that is gone.
            await remove.mutateAsync(entry.id)
            toast.success(t('journal.removed'))
            void navigate('/accounting?tab=journal', { replace: true })
          }}
          onClose={() => setStep(undefined)}
        />
      )}
      {step === 'reverse' && <ReverseDialog entry={entry} onClose={() => setStep(undefined)} />}
    </div>
  )
}

const schema = z.object({ date: requiredDate, reason })

function ReverseDialog({ entry, onClose }: { entry: JournalEntry; onClose: () => void }) {
  const { t } = useTranslation(['accounting', 'common'])
  const navigate = useNavigate()
  const reverse = useReverseEntry(entry.id)
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { date: dubaiToday(), reason: '' } })
  const dialog = useFormSubmit(form, async (values) => {
    const saved = await reverse.mutateAsync(values)
    toast.success(t('journal.reversed'))
    void navigate(`/accounting/entries/${saved.id}`)
  }, onClose)
  return (
    <FormProvider {...form}>
      <FormDialog title={t('journal.reverseTitle')} description={t('journal.reverseText')} submit={t('journal.reverse')} {...dialog} onClose={onClose}>
        <TextField name="date" label={t('journal.reverseDate')} type="date" script="code" />
        <TextAreaField name="reason" label={t('common:form.reason')} hint={t('common:form.reasonHint')} />
      </FormDialog>
    </FormProvider>
  )
}
