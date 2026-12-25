/** ISO 3166 codes. Names come from the browser in the current language. */
export const COUNTRIES = (
  'AE AF AL AM AO AR AT AU AZ BA BD BE BF BG BH BI BJ BN BO BR BT BW BY CA CD CF CG CH CI CL CM CN CO CR CU CY CZ DE DJ ' +
  'DK DO DZ EC EE EG ER ES ET FI FJ FR GA GB GE GH GM GN GR GT GW GY HK HN HR HT HU ID IE IL IN IQ IR IS IT JM JO JP KE KG ' +
  'KH KM KP KR KW KZ LA LB LK LR LS LT LU LV LY MA MD ME MG MK ML MM MN MR MT MU MV MW MX MY MZ NA NE NG NI NL NO NP NZ OM ' +
  'PA PE PG PH PK PL PS PT PY QA RO RS RU RW SA SD SE SG SI SK SL SN SO SR SS SV SY SZ TD TG TH TJ TM TN TR TT TW TZ UA UG ' +
  'US UY UZ VE VN YE ZA ZM ZW'
).split(' ')

/** Their names are in common:emirates. */
export const EMIRATES = ['abu_dhabi', 'ajman', 'dubai', 'fujairah', 'ras_al_khaimah', 'sharjah', 'umm_al_quwain'] as const
export type Emirate = (typeof EMIRATES)[number]
