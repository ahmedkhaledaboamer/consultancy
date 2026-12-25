import { ArrowLeftIcon, PrinterIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import type { LocalizedText } from '@/lib/types'
import { useFormat } from '@/lib/use-format'
import { cn } from '@/lib/utils'

/** An A4 page on screen and on paper. Paper is white, so it ignores the dark theme. */
export function PrintSheet({ title, back, tools, children }: { title: string; back: string; tools?: ReactNode; children: ReactNode }) {
  const { t } = useTranslation()
  return (
    <div className="min-h-svh bg-muted print:bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-card p-3 text-sm print:hidden">
        <Button asChild variant="outline"><Link to={back}><ArrowLeftIcon className="rtl:-scale-x-100" />{t('actions.back')}</Link></Button>
        {tools}
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-muted-foreground">{t('print.hint')}</span>
          <Button onClick={() => window.print()}><PrinterIcon />{t('print.action')}</Button>
        </div>
      </div>
      <main
        aria-label={title}
        // On a phone the page is wider than the screen and scrolls inside this box, so it must be reachable by keyboard.
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        className="overflow-x-auto p-4 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset print:overflow-visible print:p-0"
      >
        <article className="print-sheet">{children}</article>
      </main>
    </div>
  )
}

/** Both languages, the one in use first. */
export function Bilingual({ text, stacked = false, className }: { text: LocalizedText; stacked?: boolean; className?: string }) {
  const { language } = useFormat()
  const other = language === 'ar' ? 'en' : 'ar'
  const same = text.en === text.ar || !text[other]
  return (
    <span className={cn(stacked && 'grid', className)}>
      <span lang={language} dir={language === 'ar' ? 'rtl' : 'ltr'}><bdi>{text[language] || text[other]}</bdi></span>
      {!same && (
        <>
          {!stacked && <span aria-hidden> / </span>}
          <span lang={other} className={stacked ? 'print-second' : undefined}><bdi>{text[other]}</bdi></span>
        </>
      )}
    </span>
  )
}

/** A line of the header or footer: label in both languages, then the value. */
export function PrintField({ label, total = false, children }: { label: LocalizedText; total?: boolean; children: ReactNode }) {
  return (
    <div className={cn('flex justify-between gap-4', total && 'print-total')}>
      <dt className="print-muted"><Bilingual text={label} /></dt>
      <dd className="text-end font-medium">{children}</dd>
    </div>
  )
}
