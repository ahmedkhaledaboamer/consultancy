/** Text the API stores in both languages. */
export interface LocalizedText {
  en: string
  ar: string
}

/** Decimal string such as "1250.00". Never parse it to do arithmetic in the UI. */
export type Money = string
/** `YYYY-MM-DD` */
export type IsoDate = string
/** ISO 8601 with offset */
export type IsoDateTime = string

/** A member of staff, as other records refer to them. */
export interface Person {
  id: string
  name: LocalizedText
}

/** A matter as other records refer to it. The API blanks it out when the user may not see the matter. */
export type MatterRef =
  | { restricted: false; id: string; title: LocalizedText }
  | { restricted: true; id: null; title: null }

export interface ActivityItem {
  id: string
  description: LocalizedText
  actor: LocalizedText
  created_at: IsoDateTime
}
