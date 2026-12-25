/** Today in Dubai as YYYY-MM-DD, to fill in a date field. The API decides what is late or due. */
export const dubaiToday = (): string => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai' }).format(new Date())
