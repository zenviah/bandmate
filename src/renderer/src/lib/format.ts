import dayjs from 'dayjs'
import type { LineupEntry } from '@shared/types'

export { formatDisplayDate } from '@shared/dates'

/** e.g. "Sunday 20 December 2026" */
export function formatLongDate(date: string): string {
  return dayjs(date).format('dddd D MMMM YYYY')
}

/** e.g. "Alice – Vocals, Acoustic Guitar · Bob – Drums" */
export function lineupSummary(lineup: LineupEntry[]): string {
  return lineup
    .map((entry) => `${entry.memberName} – ${entry.roles.map((role) => role.roleName).join(', ')}`)
    .join(' · ')
}

export function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : pluralForm}`
}

/** Mantine number inputs give number | string; '' means "no value". */
export function toNumberOrNull(value: number | string): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (value.trim() === '') return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

export function cx(...classNames: Array<string | false | null | undefined>): string {
  return classNames.filter(Boolean).join(' ')
}
