/** Standard hourly rates in fils, before VAT, for matters without an hourly agreement. */
const RATES: Record<string, number> = { usr_002: 180_000, usr_003: 125_000, usr_007: 95_000, usr_008: 95_000 }
export const standardRate = (userId: string) => RATES[userId] ?? 95_000
