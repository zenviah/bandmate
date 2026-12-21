import { RRule, type Options, type Weekday as RRuleWeekday } from 'rrule'
import {
  formatDisplayDate,
  isoDateToUtc,
  utcToIsoDate,
  weekdayOf,
  WEEKDAY_NAMES,
  WEEKDAY_SHORT_NAMES,
  WEEKDAYS,
  type Weekday
} from './dates'
import type { Recurrence } from './schemas'

// Recurring-event rules. Shared by the backend (which creates event dates from them) and the UI
// (which previews them), so both always agree on what a schedule means.
//
// Dates are calendar days run through rrule as UTC midnights ("floating" dates). Time of day is
// stored separately on the event, so time zones and daylight saving never move a date.

export interface Schedule {
  startDate: string
  /** null = a one-off event on startDate */
  recurrence: Recurrence | null
}

export type MonthlyBy = NonNullable<Recurrence['monthlyBy']>

const RRULE_WEEKDAYS: Record<Weekday, RRuleWeekday> = {
  MO: RRule.MO,
  TU: RRule.TU,
  WE: RRule.WE,
  TH: RRule.TH,
  FR: RRule.FR,
  SA: RRule.SA,
  SU: RRule.SU
}

const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth']

export interface MonthPosition {
  dayOfMonth: number
  weekday: Weekday
  /** 1-5: which occurrence of that weekday within the month */
  nth: number
  /** true when it is also the last such weekday of the month */
  isLast: boolean
}

export function monthPosition(date: string): MonthPosition {
  const d = isoDateToUtc(date)
  const dayOfMonth = d.getUTCDate()
  const daysInMonth = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()
  return {
    dayOfMonth,
    weekday: weekdayOf(date),
    nth: Math.ceil(dayOfMonth / 7),
    isLast: dayOfMonth + 7 > daysInMonth
  }
}

/** Weekly days in Monday-first order; defaults to the start date's weekday. */
export function effectiveWeekdays(schedule: Schedule): Weekday[] {
  const chosen = schedule.recurrence?.weekdays
  if (!chosen?.length) return [weekdayOf(schedule.startDate)]
  return WEEKDAYS.filter((day) => chosen.includes(day))
}

/** Canonical form: only the fields that matter for the frequency, with defaults filled in. */
export function normalizeRecurrence(
  startDate: string,
  recurrence: Recurrence | null
): Recurrence | null {
  if (!recurrence) return null
  const base = {
    freq: recurrence.freq,
    interval: recurrence.interval,
    until: recurrence.until ?? null
  }
  if (recurrence.freq === 'weekly') {
    return { ...base, weekdays: effectiveWeekdays({ startDate, recurrence }) }
  }
  if (recurrence.freq === 'monthly') {
    return { ...base, monthlyBy: recurrence.monthlyBy ?? 'dayOfMonth' }
  }
  return base
}

export function sameSchedule(a: Schedule, b: Schedule): boolean {
  return (
    a.startDate === b.startDate &&
    JSON.stringify(normalizeRecurrence(a.startDate, a.recurrence)) ===
      JSON.stringify(normalizeRecurrence(b.startDate, b.recurrence))
  )
}

function toRRule(startDate: string, recurrence: Recurrence): RRule {
  const options: Partial<Options> = {
    dtstart: isoDateToUtc(startDate),
    interval: recurrence.interval,
    // Weeks start on the start date's weekday, so "every 2 weeks on Sun & Wed" starting on a
    // Sunday pairs that Sunday with the Wednesday after it.
    wkst: RRULE_WEEKDAYS[weekdayOf(startDate)],
    until: recurrence.until ? isoDateToUtc(recurrence.until) : null
  }
  switch (recurrence.freq) {
    case 'daily':
      options.freq = RRule.DAILY
      break
    case 'weekly':
      options.freq = RRule.WEEKLY
      options.byweekday = effectiveWeekdays({ startDate, recurrence }).map(
        (day) => RRULE_WEEKDAYS[day]
      )
      break
    case 'monthly': {
      options.freq = RRule.MONTHLY
      const position = monthPosition(startDate)
      const monthlyBy: MonthlyBy = recurrence.monthlyBy ?? 'dayOfMonth'
      if (monthlyBy === 'nthWeekday') {
        options.byweekday = [RRULE_WEEKDAYS[position.weekday].nth(position.nth)]
      } else if (monthlyBy === 'lastWeekday') {
        options.byweekday = [RRULE_WEEKDAYS[position.weekday].nth(-1)]
      } else {
        // Months without this day (e.g. the 31st) are skipped, as calendar apps do.
        options.bymonthday = [position.dayOfMonth]
      }
      break
    }
  }
  return new RRule(options)
}

/** All dates of the schedule between from and to (inclusive), in order. */
export function occurrencesBetween(schedule: Schedule, from: string, to: string): string[] {
  if (!schedule.recurrence) {
    return schedule.startDate >= from && schedule.startDate <= to ? [schedule.startDate] : []
  }
  const start = from > schedule.startDate ? from : schedule.startDate
  if (start > to) return []
  return toRRule(schedule.startDate, schedule.recurrence)
    .between(isoDateToUtc(start), isoDateToUtc(to), true)
    .map(utcToIsoDate)
}

export function occursOn(schedule: Schedule, date: string): boolean {
  return occurrencesBetween(schedule, date, date).length > 0
}

/** The next `count` dates on or after `from`. */
export function upcomingOccurrences(schedule: Schedule, from: string, count: number): string[] {
  const start = from > schedule.startDate ? from : schedule.startDate
  if (!schedule.recurrence) return schedule.startDate >= from ? [schedule.startDate] : []
  const rule = toRRule(schedule.startDate, schedule.recurrence)
  const dates: string[] = []
  let next = rule.after(isoDateToUtc(start), true)
  while (next && dates.length < count) {
    dates.push(utcToIsoDate(next))
    next = rule.after(next, false)
  }
  return dates
}

export function describeMonthlyDay(startDate: string, monthlyBy: MonthlyBy): string {
  const position = monthPosition(startDate)
  if (monthlyBy === 'nthWeekday') {
    return `the ${ORDINALS[position.nth - 1]} ${WEEKDAY_NAMES[position.weekday]}`
  }
  if (monthlyBy === 'lastWeekday') return `the last ${WEEKDAY_NAMES[position.weekday]}`
  return `day ${position.dayOfMonth}`
}

/** e.g. "Weekly on Sunday", "Every 2 weeks on Wed, Sun", "Monthly on the first Sunday". */
export function describeSchedule(schedule: Schedule): string {
  const recurrence = schedule.recurrence
  if (!recurrence) return `One-off on ${formatDisplayDate(schedule.startDate)}`

  let text: string
  switch (recurrence.freq) {
    case 'daily':
      text = recurrence.interval === 1 ? 'Daily' : `Every ${recurrence.interval} days`
      break
    case 'weekly': {
      const days = effectiveWeekdays(schedule)
      const dayText =
        days.length === 1
          ? WEEKDAY_NAMES[days[0]]
          : days.map((day) => WEEKDAY_SHORT_NAMES[day]).join(', ')
      const every = recurrence.interval === 1 ? 'Weekly' : `Every ${recurrence.interval} weeks`
      text = `${every} on ${dayText}`
      break
    }
    case 'monthly': {
      const every = recurrence.interval === 1 ? 'Monthly' : `Every ${recurrence.interval} months`
      text = `${every} on ${describeMonthlyDay(schedule.startDate, recurrence.monthlyBy ?? 'dayOfMonth')}`
      break
    }
  }
  if (recurrence.until) text += `, until ${formatDisplayDate(recurrence.until)}`
  return text
}
