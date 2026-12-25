import type { FirmInput, FirmSettings } from './types'

/** The parts of the firm profile, in the order they are shown and typed. */
export const FIRM_PARTS = [
  { key: 'identity', fields: ['name_en', 'name_ar', 'address_en', 'address_ar', 'city_en', 'city_ar', 'emirate', 'trn', 'licence'] },
  { key: 'contact', fields: ['phone', 'email'] },
  { key: 'bank', fields: ['bank_name_en', 'bank_name_ar', 'account_name_en', 'account_name_ar', 'iban', 'swift'] },
] as const satisfies { key: string; fields: (keyof FirmInput)[] }[]

export function firmValues(firm: Omit<FirmSettings, 'placeholders'>): FirmInput {
  const { name, address, city, emirate, trn, licence, phone, email, bank } = firm
  return {
    name_en: name.en, name_ar: name.ar, address_en: address.en, address_ar: address.ar, city_en: city.en, city_ar: city.ar, emirate, trn, licence, phone, email,
    bank_name_en: bank.name.en, bank_name_ar: bank.name.ar, account_name_en: bank.account_name.en, account_name_ar: bank.account_name.ar, iban: bank.iban,
    swift: bank.swift,
  }
}

export const scriptOf = (field: keyof FirmInput) => (field.endsWith('_en') ? 'english' as const : field.endsWith('_ar') ? 'arabic' as const : 'code' as const)
