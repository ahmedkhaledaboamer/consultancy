/** The next reference in a series, such as TSK-0061. Numbers are never reused. */
export function nextId(prefix: string, rows: { id: string }[], width = 4): string {
  const last = Math.max(0, ...rows.filter((r) => r.id.startsWith(prefix)).map((r) => Number(r.id.slice(prefix.length)) || 0))
  return `${prefix}${String(last + 1).padStart(width, '0')}`
}

/** Invoice, credit note and quotation numbers run on through the years: INV-2026-0031. */
export function nextYearlyId(prefix: string, rows: { id: string }[], year: string): string {
  const last = Math.max(0, ...rows.map((r) => Number(r.id.split('-')[2]) || 0))
  return `${prefix}-${year}-${String(last + 1).padStart(4, '0')}`
}
