import { afterEach, describe, expect, it } from 'vitest'
import {
  describeSchedule,
  monthPosition,
  normalizeRecurrence,
  occurrencesBetween,
  occursOn,
  sameSchedule,
  upcomingOccurrences,
  type Schedule
} from './recurrence'

// Reference calendar: 1 Dec 2026 is a Tuesday, so the Sundays of December 2026 are 6, 13, 20, 27.

const weeklySunday: Schedule = {
  startDate: '2026-12-06',
  recurrence: { freq: 'weekly', interval: 1, weekdays: ['SU'] }
}

describe('occurrencesBetween', () => {
  it('lists weekly dates within the range', () => {
    expect(occurrencesBetween(weeklySunday, '2026-12-01', '2026-12-31')).toEqual([
      '2026-12-06',
      '2026-12-13',
      '2026-12-20',
      '2026-12-27'
    ])
  })

  it('never returns dates before the start date', () => {
    expect(occurrencesBetween(weeklySunday, '2026-11-01', '2026-12-10')).toEqual(['2026-12-06'])
  })

  it('starts mid-series when the range starts later', () => {
    expect(occurrencesBetween(weeklySunday, '2026-12-14', '2026-12-28')).toEqual([
      '2026-12-20',
      '2026-12-27'
    ])
  })

  it('defaults weekly days to the start date weekday', () => {
    const schedule: Schedule = {
      startDate: '2026-12-06',
      recurrence: { freq: 'weekly', interval: 1 }
    }
    expect(occurrencesBetween(schedule, '2026-12-01', '2026-12-15')).toEqual([
      '2026-12-06',
      '2026-12-13'
    ])
  })

  it('handles fortnightly events', () => {
    const schedule: Schedule = {
      startDate: '2026-12-06',
      recurrence: { freq: 'weekly', interval: 2, weekdays: ['SU'] }
    }
    expect(occurrencesBetween(schedule, '2026-12-01', '2027-01-05')).toEqual([
      '2026-12-06',
      '2026-12-20',
      '2027-01-03'
    ])
  })

  it('groups several weekdays into the same week as the start date', () => {
    const schedule: Schedule = {
      startDate: '2026-12-06',
      recurrence: { freq: 'weekly', interval: 2, weekdays: ['SU', 'WE'] }
    }
    expect(occurrencesBetween(schedule, '2026-12-01', '2027-01-07')).toEqual([
      '2026-12-06',
      '2026-12-09',
      '2026-12-20',
      '2026-12-23',
      '2027-01-03',
      '2027-01-06'
    ])
  })

  it('handles daily intervals', () => {
    const schedule: Schedule = {
      startDate: '2026-12-01',
      recurrence: { freq: 'daily', interval: 3 }
    }
    expect(occurrencesBetween(schedule, '2026-12-01', '2026-12-10')).toEqual([
      '2026-12-01',
      '2026-12-04',
      '2026-12-07',
      '2026-12-10'
    ])
  })

  it('repeats monthly on a day of the month', () => {
    const schedule: Schedule = {
      startDate: '2026-01-15',
      recurrence: { freq: 'monthly', interval: 1, monthlyBy: 'dayOfMonth' }
    }
    expect(occurrencesBetween(schedule, '2026-01-01', '2026-04-30')).toEqual([
      '2026-01-15',
      '2026-02-15',
      '2026-03-15',
      '2026-04-15'
    ])
  })

  it('skips months that do not have the day', () => {
    const schedule: Schedule = {
      startDate: '2027-01-31',
      recurrence: { freq: 'monthly', interval: 1, monthlyBy: 'dayOfMonth' }
    }
    expect(occurrencesBetween(schedule, '2027-01-01', '2027-05-31')).toEqual([
      '2027-01-31',
      '2027-03-31',
      '2027-05-31'
    ])
  })

  it('repeats monthly on the nth weekday', () => {
    const schedule: Schedule = {
      startDate: '2026-12-06', // first Sunday of December
      recurrence: { freq: 'monthly', interval: 1, monthlyBy: 'nthWeekday' }
    }
    expect(occurrencesBetween(schedule, '2026-12-01', '2027-02-28')).toEqual([
      '2026-12-06',
      '2027-01-03',
      '2027-02-07'
    ])
  })

  it('repeats monthly on the last weekday', () => {
    const schedule: Schedule = {
      startDate: '2026-12-27', // last Sunday of December
      recurrence: { freq: 'monthly', interval: 1, monthlyBy: 'lastWeekday' }
    }
    expect(occurrencesBetween(schedule, '2026-12-01', '2027-02-28')).toEqual([
      '2026-12-27',
      '2027-01-31',
      '2027-02-28'
    ])
  })

  it('treats the end date as inclusive', () => {
    const schedule: Schedule = {
      startDate: '2026-12-06',
      recurrence: { freq: 'weekly', interval: 1, weekdays: ['SU'], until: '2026-12-20' }
    }
    expect(occurrencesBetween(schedule, '2026-12-01', '2027-01-31')).toEqual([
      '2026-12-06',
      '2026-12-13',
      '2026-12-20'
    ])
  })

  it('returns the single date of a one-off event only when it is in range', () => {
    const once: Schedule = { startDate: '2026-12-25', recurrence: null }
    expect(occurrencesBetween(once, '2026-12-01', '2026-12-31')).toEqual(['2026-12-25'])
    expect(occurrencesBetween(once, '2026-12-26', '2026-12-31')).toEqual([])
    expect(occurrencesBetween(once, '2026-12-01', '2026-12-24')).toEqual([])
  })

  describe('time zones', () => {
    const originalTz = process.env.TZ
    afterEach(() => {
      process.env.TZ = originalTz
    })

    it('gives the same dates in any time zone', () => {
      const results = ['Pacific/Auckland', 'America/Los_Angeles', 'UTC'].map((tz) => {
        process.env.TZ = tz
        return occurrencesBetween(weeklySunday, '2026-12-01', '2027-04-30')
      })
      expect(results[0]).toEqual(results[2])
      expect(results[1]).toEqual(results[2])
      expect(results[2]).toContain('2027-04-04')
    })
  })
})

describe('occursOn / upcomingOccurrences', () => {
  it('checks single dates', () => {
    expect(occursOn(weeklySunday, '2026-12-13')).toBe(true)
    expect(occursOn(weeklySunday, '2026-12-14')).toBe(false)
    expect(occursOn(weeklySunday, '2026-11-29')).toBe(false)
  })

  it('lists the next dates from a given day', () => {
    expect(upcomingOccurrences(weeklySunday, '2026-12-15', 3)).toEqual([
      '2026-12-20',
      '2026-12-27',
      '2027-01-03'
    ])
    expect(
      upcomingOccurrences({ startDate: '2026-12-25', recurrence: null }, '2026-12-15', 3)
    ).toEqual(['2026-12-25'])
  })
})

describe('monthPosition', () => {
  it('describes where a date falls in its month', () => {
    expect(monthPosition('2026-12-27')).toEqual({
      dayOfMonth: 27,
      weekday: 'SU',
      nth: 4,
      isLast: true
    })
    expect(monthPosition('2026-12-06')).toEqual({
      dayOfMonth: 6,
      weekday: 'SU',
      nth: 1,
      isLast: false
    })
  })
})

describe('describeSchedule', () => {
  it('describes common schedules', () => {
    expect(describeSchedule(weeklySunday)).toBe('Weekly on Sunday')
    expect(
      describeSchedule({
        startDate: '2026-12-06',
        recurrence: { freq: 'weekly', interval: 2, weekdays: ['SU', 'WE'] }
      })
    ).toBe('Every 2 weeks on Wed, Sun')
    expect(
      describeSchedule({
        startDate: '2026-12-06',
        recurrence: { freq: 'monthly', interval: 1, monthlyBy: 'nthWeekday' }
      })
    ).toBe('Monthly on the first Sunday')
    expect(
      describeSchedule({
        startDate: '2026-12-27',
        recurrence: { freq: 'monthly', interval: 3, monthlyBy: 'lastWeekday', until: '2027-12-31' }
      })
    ).toBe('Every 3 months on the last Sunday, until Fri 31 Dec 2027')
    expect(describeSchedule({ startDate: '2026-12-25', recurrence: null })).toBe(
      'One-off on Fri 25 Dec 2026'
    )
  })
})

describe('normalizeRecurrence / sameSchedule', () => {
  it('fills in defaults and drops irrelevant fields', () => {
    expect(
      normalizeRecurrence('2026-12-06', {
        freq: 'daily',
        interval: 1,
        weekdays: ['MO'],
        monthlyBy: 'nthWeekday'
      })
    ).toEqual({ freq: 'daily', interval: 1, until: null })
  })

  it('treats equivalent schedules as the same', () => {
    expect(
      sameSchedule(weeklySunday, {
        startDate: '2026-12-06',
        recurrence: { freq: 'weekly', interval: 1, until: null }
      })
    ).toBe(true)
    expect(
      sameSchedule(weeklySunday, {
        startDate: '2026-12-06',
        recurrence: { freq: 'weekly', interval: 2, weekdays: ['SU'] }
      })
    ).toBe(false)
    expect(sameSchedule(weeklySunday, { ...weeklySunday, startDate: '2026-12-13' })).toBe(false)
  })
})
