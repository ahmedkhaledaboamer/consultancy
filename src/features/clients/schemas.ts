import { z } from 'zod'
import {
  email, message, optionalEmail, optionalPhone, percentHundredths, phone, reason, requiredDate, requiredText, text,
} from '@/lib/validation'
import {
  CLIENT_SOURCES, ID_TYPES, LICENCE_AUTHORITIES, type Client, type ClientInput, type ContactInput,
} from './types'

const oneOf = <const T extends readonly string[]>(values: T) => z.enum(values, message('required'))

const common = {
  name_en: requiredText,
  name_ar: requiredText,
  consultant_id: requiredText,
  phone,
  email,
  address: requiredText,
  preferred_language: oneOf(['en', 'ar']),
  source: oneOf(CLIENT_SOURCES),
}

const owner = z
  .object({
    name_en: text,
    name_ar: text,
    percent: requiredText.refine((v) => {
      const share = percentHundredths(v)
      return !v || (share !== null && share > 0 && share <= 100_00)
    }, message('percent')),
  })
  // Runs even when another field is wrong, so all messages appear together.
  .refine((v) => v.name_en || v.name_ar, { path: ['name_en'], error: message('oneName'), when: () => true })

const individual = z.object({
  type: z.literal('individual'),
  ...common,
  nationality: requiredText,
  id_type: oneOf(ID_TYPES),
  id_number: requiredText,
  id_expires_on: requiredDate,
})

const company = z
  .object({
    type: z.literal('company'),
    ...common,
    licence_number: requiredText,
    licence_authority: oneOf(LICENCE_AUTHORITIES),
    licence_expires_on: requiredDate,
    trn: text.refine((v) => !v || /^\d{15}$/.test(v), message('trn')),
    signatory_en: text,
    signatory_ar: text,
    owners: z
      .array(owner)
      .min(1, message('owners'))
      .refine((rows) => rows.reduce((total, row) => total + (percentHundredths(row.percent) ?? 0), 0) <= 100_00, {
        path: ['root'],
        error: message('percentTotal'),
      }),
  })
  .refine((v) => v.signatory_en || v.signatory_ar, { path: ['signatory_en'], error: message('oneName'), when: () => true })

export const clientSchema = z.discriminatedUnion('type', [individual, company])

/** The form keeps the fields of both types, so switching back and forth loses nothing. */
export type ClientFormValues = { [K in Exclude<keyof ClientInput, 'owners' | 'type'>]-?: string } & {
  type: ClientInput['type']
  owners: { name_en: string; name_ar: string; percent: string }[]
}

export const EMPTY_OWNER = { name_en: '', name_ar: '', percent: '' }

export function clientDefaults(client: Client | undefined, language: 'en' | 'ar'): ClientFormValues {
  return {
    type: client?.type ?? 'individual',
    name_en: client?.name.en ?? '',
    name_ar: client?.name.ar ?? '',
    consultant_id: client?.consultant.id ?? '',
    phone: client?.phone ?? '',
    email: client?.email ?? '',
    address: client?.address[language] ?? '',
    preferred_language: client?.preferred_language ?? language,
    source: client?.source ?? '',
    nationality: client?.individual?.nationality ?? '',
    id_type: client?.individual?.id_type ?? 'emirates_id',
    id_number: client?.individual?.id_number ?? '',
    id_expires_on: client?.individual?.id_expires_on ?? '',
    licence_number: client?.company?.licence_number ?? '',
    licence_authority: client?.company?.licence_authority ?? '',
    licence_expires_on: client?.company?.licence_expires_on ?? '',
    trn: client?.company?.trn ?? '',
    signatory_en: client?.company?.signatory.en ?? '',
    signatory_ar: client?.company?.signatory.ar ?? '',
    owners: client?.company?.owners.map((o) => ({ name_en: o.name.en, name_ar: o.name.ar, percent: o.percent })) ?? [EMPTY_OWNER],
  }
}

export const contactSchema: z.ZodType<ContactInput, ContactInput> = z
  .object({
    name_en: text,
    name_ar: text,
    position: text,
    phone: optionalPhone,
    email: optionalEmail,
    primary: z.boolean(),
  })
  .refine((v) => v.name_en || v.name_ar, { path: ['name_en'], error: message('oneName'), when: () => true })
  .refine((v) => v.phone || v.email, { path: ['phone'], error: message('contactWay'), when: () => true })

export const reasonSchema = z.object({ reason })
