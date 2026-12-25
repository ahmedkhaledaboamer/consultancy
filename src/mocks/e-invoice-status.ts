import type { EInvoiceStatus } from '@/features/billing/types'
import type { Exemption } from '@/features/einvoicing/types'
import { db } from './db'
import { today } from './db/clock'
import type { DbClient } from './db/types'
import type { DbBuyer, DbEInvoice, DbInvoice } from './db/types-work'
import { buyerOf } from './parties'

/** For something that is issued on a day. Only the client and the start date decide it. */
export function exemptionOn(day: string, buyer: DbBuyer): Exemption | null {
  const { starts_on } = db.eInvoicing
  if (!starts_on || day < starts_on) return 'before_start'
  return buyer.in_business ? null : 'consumer'
}

export function statusOf({ exempt, attempts }: DbEInvoice): EInvoiceStatus {
  if (exempt) return 'not_required'
  const last = attempts.at(-1)
  return last ? (last.answer?.outcome ?? 'pending') : 'not_sent'
}

/** A draft shows what would be true if it were issued today. */
export function invoiceEStatus(i: DbInvoice, client: DbClient): EInvoiceStatus {
  if (i.cancelled) return 'not_required'
  return statusOf(i.e_invoice ?? { exempt: exemptionOn(today(), buyerOf(client)), attempts: [] })
}
