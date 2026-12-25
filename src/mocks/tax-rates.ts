import { db } from './db'

/** The rate of a tax category on a day, in hundredths of a percent. Rates with a later start change nothing before it. */
export function rateOn(category: string, date: string): number {
  return db.taxRates
    .filter((row) => row.category === category && row.effective_from <= date)
    .toSorted((a, b) => a.effective_from.localeCompare(b.effective_from))
    .at(-1)?.rate ?? 0
}
