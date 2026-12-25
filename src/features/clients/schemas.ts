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
  city: requiredText,
  country: requiredText,
  emirate: text,
  region: text,
  participant_id: text.refine((v) => !v || /^\d{10}$/.test(v), message('tenDigits')),
  trn: text.refine((v) => !v || /^\d{15}$/.test(v), message('trn')),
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

const hasEmirate = (v: { country: string; emirate: string }) => v.country !== 'AE' || v.emirate !== ''
const emirateMissing = { path: ['emirate'], error: message('required'), when: () => true }

const individual = z
  .object({
    type: z.literal('individual'),
    ...common,
    nationality: requiredText,
    id_type: oneOf(ID_TYPES),
    id_number: requiredText,
    id_expires_on: requiredDate,
    in_business: z.boolean(),
  })
  .refine(hasEmirate, emirateMissing)

const company = z
  .object({
    type: z.literal('company'),
    ...common,
    licence_number: requiredText,
    licence_authority: oneOf(LICENCE_AUTHORITIES),
    licence_expires_on: requiredDate,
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
  .refine(hasEmirate, emirateMissing)

/** The form keeps the fields of both types, so switching back and forth loses nothing. */
export type ClientFormValues = { [K in Exclude<keyof ClientInput, 'owners' | 'type' | 'in_business'>]-?: string } & {
  type: ClientInput['type']
  in_business: boolean
  owners: { name_en: string; name_ar: string; percent: string }[]
}

/** Which fields are on the screen. The others are remembered, but neither checked nor sent. */
export const shownFields = ({ type, country, in_business }: Pick<ClientFormValues, 'type' | 'country' | 'in_business'>) => {
  const business = type === 'company' || in_business
  return { emirate: country === 'AE', region: country !== '' && country !== 'AE', trn: business, participant_id: business && country === 'AE' }
}

export const clientSchema = z.preprocess((values: ClientFormValues) => {
  const hidden = Object.entries(shownFields(values)).filter(([, shown]) => !shown)
  return { ...values, ...Object.fromEntries(hidden.map(([field]) => [field, ''])) }
}, z.discriminatedUnion('type', [individual, company]))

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
    city: client?.city[language] ?? '',
    country: client?.country ?? 'AE',
    emirate: client?.emirate ?? '',
    region: client?.region[language] ?? '',
    participant_id: client?.participant_id ?? '',
    preferred_language: client?.preferred_language ?? language,
    source: client?.source ?? '',
    nationality: client?.individual?.nationality ?? '',
    id_type: client?.individual?.id_type ?? 'emirates_id',
    id_number: client?.individual?.id_number ?? '',
    id_expires_on: client?.individual?.id_expires_on ?? '',
    in_business: client?.individual?.in_business ?? false,
    licence_number: client?.company?.licence_number ?? '',
    licence_authority: client?.company?.licence_authority ?? '',
    licence_expires_on: client?.company?.licence_expires_on ?? '',
    trn: client?.company?.trn ?? client?.individual?.trn ?? '',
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
