import type { Kyc, KycDocument, KycDocumentKey, KycStatus } from '@/features/clients/types'
import type { LocalizedText } from '@/lib/types'
import { person } from './access'
import { daysBetween, today } from './db/clock'
import type { DbClient } from './db/types'

/** Documents are flagged this many days before they expire. */
const WARNING_DAYS = 60

const NAMES: Record<KycDocumentKey, LocalizedText> = {
  id_document: { en: 'Emirates ID or passport', ar: 'الهوية الإماراتية أو جواز السفر' },
  proof_of_address: { en: 'Proof of address', ar: 'إثبات العنوان' },
  source_of_funds: { en: 'Source of funds', ar: 'مصدر الأموال' },
  trade_licence: { en: 'Trade licence', ar: 'الرخصة التجارية' },
  memorandum: { en: 'Memorandum of association', ar: 'عقد التأسيس' },
  signatory_id: { en: 'Signatory’s ID', ar: 'هوية المفوض بالتوقيع' },
  owner_ids: { en: 'Owners’ IDs', ar: 'هويات الملّاك' },
  vat_certificate: { en: 'VAT certificate', ar: 'شهادة ضريبة القيمة المضافة' },
}

export const DOCUMENTS_BY_TYPE: Record<DbClient['type'], KycDocumentKey[]> = {
  individual: ['id_document', 'proof_of_address', 'source_of_funds'],
  company: ['trade_licence', 'memorandum', 'signatory_id', 'owner_ids', 'proof_of_address', 'vat_certificate'],
}

export function kycDocuments(client: DbClient): KycDocument[] {
  const identityExpiry = client.individual?.id_expires_on ?? client.company?.licence_expires_on ?? null
  return client.kyc.documents.map(({ key, received_on, expires_on }) => {
    const expiry_from_client = key === 'id_document' || key === 'trade_licence'
    const expiry = expiry_from_client ? identityExpiry : expires_on
    const days_remaining = expiry ? daysBetween(today(), expiry) : null
    return {
      key,
      required: key !== 'vat_certificate',
      received_on,
      expires_on: expiry,
      expiry_from_client,
      days_remaining,
      state: !received_on
        ? 'missing'
        : days_remaining === null || days_remaining > WARNING_DAYS
          ? 'valid'
          : days_remaining < 0 ? 'expired' : 'expiring',
    }
  })
}

export function kycStatus(client: DbClient): KycStatus {
  const lapsed = kycDocuments(client).some((d) => d.required && d.state === 'expired')
  return client.kyc.status === 'approved' && lapsed ? 'expired' : client.kyc.status
}

export function approvalBlockers(client: DbClient): LocalizedText[] {
  const blockers: LocalizedText[] = kycDocuments(client)
    .filter((d) => d.required && (d.state === 'missing' || d.state === 'expired'))
    .map(({ key, state }) =>
      state === 'missing'
        ? { en: `${NAMES[key].en} is missing`, ar: `المستند ناقص: ${NAMES[key].ar}` }
        : { en: `${NAMES[key].en} has expired`, ar: `انتهت صلاحية المستند: ${NAMES[key].ar}` },
    )
  if (!client.kyc.risk) blockers.push({ en: 'No risk rating is set', ar: 'لم يُحدَّد تصنيف المخاطر' })
  if (client.kyc.screening !== 'clear') {
    blockers.push({ en: 'Sanctions screening is not clear', ar: 'لم تكتمل نتيجة التحري عن العقوبات بشكل سليم' })
  }
  return blockers
}

export const toKyc = (client: DbClient): Kyc => ({
  status: kycStatus(client),
  risk: client.kyc.risk,
  pep: client.kyc.pep,
  screening: client.kyc.screening,
  screened_on: client.kyc.screened_on,
  documents: kycDocuments(client),
  approval_blockers: approvalBlockers(client),
  decisions: client.kyc.decisions.toReversed().map((d) => ({ ...d, by: person(d.by) })),
})
