import type { ReactNode } from 'react'

export interface Detail {
  label: string
  value: ReactNode
  /** Phone numbers, emails and reference numbers read left to right in Arabic too. */
  ltr?: boolean
  wide?: boolean
}

/** Read-only label and value pairs. */
export function DetailsList({ items }: { items: Detail[] }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 px-4 pb-4 text-sm sm:grid-cols-2">
      {items.map((item) => (
        <div key={item.label} className={item.wide ? 'sm:col-span-2' : undefined}>
          <dt className="text-muted-foreground">{item.label}</dt>
          <dd className="mt-0.5 font-medium break-words">
            {item.value ? item.ltr ? <bdi dir="ltr">{item.value}</bdi> : item.value : '—'}
          </dd>
        </div>
      ))}
    </dl>
  )
}
