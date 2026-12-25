import { SearchIcon, XIcon } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'

export interface Option {
  value: string
  label: string
}

const TYPING_PAUSE = 300

export function SearchBox({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const [draft, setDraft] = useState(value)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  // Follow changes made elsewhere, such as "Clear filters".
  const [known, setKnown] = useState(value)
  if (value !== known) {
    setKnown(value)
    setDraft(value)
  }
  useEffect(() => () => clearTimeout(timer.current), [])
  return (
    <div className="relative min-w-52 flex-1 max-md:basis-full md:max-w-xs">
      <SearchIcon aria-hidden className="pointer-events-none absolute inset-y-0 start-2.5 my-auto size-4 text-muted-foreground" />
      <Input
        type="search"
        aria-label={label}
        placeholder={label}
        value={draft}
        onChange={(event) => {
          const next = event.target.value
          setDraft(next)
          clearTimeout(timer.current)
          timer.current = setTimeout(() => {
            setKnown(next.trim())
            onChange(next.trim())
          }, TYPING_PAUSE)
        }}
        className="ps-8"
      />
    </div>
  )
}

/** The first choice, "all", clears the filter. */
export function FilterSelect({
  label,
  all,
  value,
  options,
  onChange,
  className,
}: {
  label: string
  all: string
  value: string
  options: Option[]
  onChange: (value: string) => void
  className?: string
}) {
  return (
    <NativeSelect aria-label={label} value={value} onChange={(event) => onChange(event.target.value)} className={className}>
      <option value="">{all}</option>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </NativeSelect>
  )
}

/** Column headers are hidden on phones, so sorting moves into a menu there. */
export function MobileSort({ value, options, onChange }: { value: string; options: Option[]; onChange: (value: string) => void }) {
  const { t } = useTranslation()
  return (
    <NativeSelect aria-label={t('table.sort')} value={value} onChange={(event) => onChange(event.target.value)} className="md:hidden">
      {options.flatMap(({ value: field, label }) => [
        <option key={field} value={field}>{t('table.sortAscending', { field: label })}</option>,
        <option key={`-${field}`} value={`-${field}`}>{t('table.sortDescending', { field: label })}</option>,
      ])}
    </NativeSelect>
  )
}

export function FilterBar({ filtered, onReset, children }: { filtered: boolean; onReset: () => void; children: ReactNode }) {
  const { t } = useTranslation()
  return (
    <div role="search" className="flex flex-wrap items-center gap-2 border-b p-3">
      {children}
      {filtered && (
        <Button variant="ghost" onClick={onReset}>
          <XIcon />
          {t('table.clearFilters')}
        </Button>
      )}
    </div>
  )
}
