// Wording that many operations share.

export const REASON = 'Required, at least 10 characters after trimming.'
export const DATE = 'Required, `YYYY-MM-DD`.'
export const MONEY = 'Required, a decimal string above zero with up to 12 digits and 2 decimals.'
export const MONEY_OPTIONAL = 'Empty, or a decimal string above zero with up to 12 digits and 2 decimals.'
export const REQUIRED = 'Required.'
export const EITHER_NAME = 'Required unless the other language is filled in.'

export const VISIBLE_MATTER =
  'The matter must be visible to the user: it is not confidential, or the user leads it, is on its team, created it, or has `matters.view_confidential`. Otherwise 403, without a word about the matter.'
export const VISIBLE_CASE =
  'The matter of the case must be visible to the user. A consultant also needs to be responsible for the case, or to lead, be on the team of, or have created its matter. Otherwise 403.'
export const HIDDEN_ROWS = 'Records of matters that the user may not see are left out of the list and of the totals.'
export const MASKED =
  'The record itself is not hidden from people who bill, but everything that would identify a confidential matter is null: its title, its reference and the descriptions.'

export const SEARCH =
  'Free text. Ignores case, Arabic diacritics and spelling variants of alef, taa marbuta and yaa.'

export const CLOSED_MATTER = 'The matter is closed, so nothing about it can change.'
export const CLOSED_CASE = 'The case or its matter is closed.'
export const KEPT_TEXT =
  'Text that is sent back unchanged in the language of the request keeps its stored translation. New text is stored as typed for both languages.'
