// Calendar-date helpers for 'YYYY-MM-DD' strings.
// Dates are treated as "floating" calendar days (UTC midnight internally), so results never shift
// with the computer's time zone or daylight saving.

export type Weekday = 'MO' | 'TU' | 'WE' | 'TH' | 'FR' | 'SA' | 'SU'

/** Weekdays in JavaScript getUTCDay() order (0 = Sunday). */
export const WEEKDAYS_BY_JS_INDEX: readonly Weekday[] = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']

/** Weekdays in display order (Monday first). */
export const WEEKDAYS: readonly Weekday[] = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU']

export const WEEKDAY_NAMES: Record<Weekday, string> = {
  MO: 'Monday',
  TU: 'Tuesday',
  WE: 'Wednesday',
  TH: 'Thursday',
  FR: 'Friday',
  SA: 'Saturday',
  SU: 'Sunday'
}

export const WEEKDAY_SHORT_NAMES: Record<Weekday, string> = {
  MO: 'Mon',
  TU: 'Tue',
  WE: 'Wed',
  TH: 'Thu',
  FR: 'Fri',
  SA: 'Sat',
  SU: 'Sun'
}

const MONTH_SHORT_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec'
]

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

export function isoDateToUtc(date: string): Date {
  const match = ISO_DATE.exec(date)
  if (!match) throw new Error(`Invalid date "${date}" (expected YYYY-MM-DD)`)
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
}

export function utcToIsoDate(date: Date): string {
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`
}

/** Today's date in the local time zone of whoever calls it (use on the client). */
export function localToday(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

export function addDays(date: string, days: number): string {
  const d = isoDateToUtc(date)
  d.setUTCDate(d.getUTCDate() + days)
  return utcToIsoDate(d)
}

export function daysBetween(from: string, to: string): number {
  return Math.round((isoDateToUtc(to).getTime() - isoDateToUtc(from).getTime()) / 86_400_000)
}

export function weekdayOf(date: string): Weekday {
  return WEEKDAYS_BY_JS_INDEX[isoDateToUtc(date).getUTCDay()]
}

export function maxDate(a: string, b: string): string {
  return a > b ? a : b
}

/** e.g. "Sun 20 Dec 2026" */
export function formatDisplayDate(date: string): string {
  const d = isoDateToUtc(date)
  const weekday = WEEKDAY_SHORT_NAMES[WEEKDAYS_BY_JS_INDEX[d.getUTCDay()]]
  return `${weekday} ${d.getUTCDate()} ${MONTH_SHORT_NAMES[d.getUTCMonth()]} ${d.getUTCFullYear()}`
}
