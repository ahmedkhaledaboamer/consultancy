import type { FirmProfile, Party } from '@/features/billing/types'
import type { LicenceAuthority } from '@/features/clients/types'
import type { Emirate } from '@/lib/countries'
import { formatCountry } from '@/lib/format'
import type { LocalizedText } from '@/lib/types'
import type { DbAddress, DbClient } from './db/types'
import type { DbBuyer, DbFirm } from './db/types-work'

// The two sides of a paper, and the address each of them has on it. The seed uses this too, so it must not read the database.

const NONE: LocalizedText = { en: '', ar: '' }

const EMIRATE_NAMES: Record<Emirate, LocalizedText> = {
  abu_dhabi: { en: 'Abu Dhabi', ar: 'أبوظبي' },
  ajman: { en: 'Ajman', ar: 'عجمان' },
  dubai: { en: 'Dubai', ar: 'دبي' },
  fujairah: { en: 'Fujairah', ar: 'الفجيرة' },
  ras_al_khaimah: { en: 'Ras Al Khaimah', ar: 'رأس الخيمة' },
  sharjah: { en: 'Sharjah', ar: 'الشارقة' },
  umm_al_quwain: { en: 'Umm Al Quwain', ar: 'أم القيوين' },
}

/** The emirate, or the state or province of an address outside the UAE. */
export const subdivisionOf = (a: DbAddress): LocalizedText => (a.country === 'AE' ? (a.emirate ? EMIRATE_NAMES[a.emirate] : NONE) : a.region)

/** "UAE" is short enough for an address to stay on one line of the paper. */
const countryName = (code: string, language: 'en' | 'ar') => (code === 'AE' && language === 'en' ? 'UAE' : formatCountry(code, language))

/** The whole address in one line. A city with the same name as its emirate appears once. */
export function fullAddress(a: DbAddress): LocalizedText {
  const line = (language: 'en' | 'ar') => {
    const parts = [a.address, a.city, subdivisionOf(a)].map((part) => part[language])
    return [...new Set([...parts, countryName(a.country, language)])].filter(Boolean).join(language === 'ar' ? '، ' : ', ')
  }
  return { en: line('en'), ar: line('ar') }
}

export const firmAddress = ({ address, city, emirate }: DbFirm): DbAddress => ({ address, city, emirate, region: NONE, country: 'AE' })

/** The firm as papers show it. */
export function toFirm(firm: DbFirm): FirmProfile {
  const { name, trn, licence, phone, email, bank, placeholder } = firm
  return { name, address: fullAddress(firmAddress(firm)), trn, licence, phone, email, bank, placeholder }
}

const FREE_ZONES: LicenceAuthority[] = ['difc', 'dmcc', 'jafza', 'dafza', 'dda', 'adgm']

/** What a paper needs to know about the client. An issued paper keeps its own copy. */
export const buyerOf = (client: DbClient): DbBuyer =>
  structuredClone({
    name: client.name,
    address: client.address,
    city: client.city,
    emirate: client.emirate,
    region: client.region,
    country: client.country,
    trn: client.company?.trn ?? client.individual?.trn ?? null,
    participant_id: client.participant_id,
    in_business: client.individual?.in_business ?? true,
    free_zone: client.company !== null && FREE_ZONES.includes(client.company.licence_authority),
  })

/** Issued papers keep the details of their day. A draft has none yet. */
export function toParty(client: DbClient, paper: { buyer?: DbBuyer } = {}): Party {
  const buyer = paper.buyer ?? buyerOf(client)
  return { id: client.id, name: buyer.name, address: fullAddress(buyer), trn: buyer.trn }
}
