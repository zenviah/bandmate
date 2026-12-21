import { and, asc, count, eq, gte, inArray, lte, sql } from 'drizzle-orm'
import { maxDate } from '@shared/dates'
import { occurrencesBetween, occursOn, type Schedule } from '@shared/recurrence'
import type { InstanceRange } from '@shared/schemas'
import type {
  InstanceDetail,
  InstanceSummary,
  LineupEntry,
  ScheduleChange,
  SetlistItem
} from '@shared/types'
import type { AppDb, Executor } from '../db/connection'
import {
  eventInstances,
  events,
  instanceAssignments,
  instanceSongs,
  members,
  roles,
  songs
} from '../db/schema'
import { chunk, newId, notFound, nowIso } from '../util'

// Event dates ("instances") are created lazily: whenever a date range is listed, any dates the
// events' schedules produce in that range are inserted first. So there is no generation horizon
// to manage, and a date row exists before anyone adds a lineup, songs or notes to it.

/** Inserts the missing scheduled dates between from and to (inclusive). */
export function ensureOccurrences(db: Executor, from: string, to: string, eventId?: string): void {
  const eventRows = db
    .select()
    .from(events)
    .where(eventId ? eq(events.id, eventId) : undefined)
    .all()
  const now = nowIso()
  const missing: (typeof eventInstances.$inferInsert)[] = []

  for (const event of eventRows) {
    const start = maxDate(from, event.materializeFrom)
    if (start > to) continue
    const schedule: Schedule = { startDate: event.startDate, recurrence: event.recurrence ?? null }
    const dates = occurrencesBetween(schedule, start, to)
    if (dates.length === 0) continue

    const existing = new Set(
      db
        .select({ occurrenceDate: eventInstances.occurrenceDate })
        .from(eventInstances)
        .where(
          and(
            eq(eventInstances.eventId, event.id),
            gte(eventInstances.occurrenceDate, start),
            lte(eventInstances.occurrenceDate, to)
          )
        )
        .all()
        .map((row) => row.occurrenceDate)
    )
    for (const date of dates) {
      if (existing.has(date)) continue
      missing.push({
        id: newId(),
        eventId: event.id,
        occurrenceDate: date,
        date,
        skipped: false,
        notes: '',
        createdAt: now,
        updatedAt: now
      })
    }
  }

  for (const rows of chunk(missing, 200)) {
    db.insert(eventInstances).values(rows).onConflictDoNothing().run()
  }
}

/** Ids of the given dates that have a lineup or songs. */
function idsWithContent(db: Executor, instanceIds: string[]): Set<string> {
  const ids = new Set<string>()
  for (const batch of chunk(instanceIds, 500)) {
    db.selectDistinct({ id: instanceAssignments.instanceId })
      .from(instanceAssignments)
      .where(inArray(instanceAssignments.instanceId, batch))
      .all()
      .forEach((row) => ids.add(row.id))
    db.selectDistinct({ id: instanceSongs.instanceId })
      .from(instanceSongs)
      .where(inArray(instanceSongs.instanceId, batch))
      .all()
      .forEach((row) => ids.add(row.id))
  }
  return ids
}

/**
 * Brings an event's existing dates in line with its edited schedule:
 *  - empty dates that no longer fit are removed;
 *  - dates with a lineup, songs or notes that no longer fit are kept as standalone ("detached");
 *  - standalone dates that fit again are re-attached.
 * Past dates are left alone, unless no past date was ever used, in which case the whole series is
 * rebuilt (so a mistake made while setting an event up is easy to fix).
 */
export function reconcileSchedule(
  tx: Executor,
  eventId: string,
  schedule: Schedule,
  today: string
): ScheduleChange {
  const rows = tx
    .select({
      id: eventInstances.id,
      occurrenceDate: eventInstances.occurrenceDate,
      date: eventInstances.date,
      notes: eventInstances.notes
    })
    .from(eventInstances)
    .where(eq(eventInstances.eventId, eventId))
    .all()
  const withContent = idsWithContent(
    tx,
    rows.map((row) => row.id)
  )
  const isUsed = (row: (typeof rows)[number]): boolean =>
    row.notes.trim() !== '' || withContent.has(row.id)

  const cutoff = rows.some((row) => row.date < today && isUsed(row)) ? today : null
  const inScope = (row: (typeof rows)[number]): boolean => cutoff === null || row.date >= cutoff
  const change: ScheduleChange = { removed: 0, detached: 0, reattached: 0 }
  const now = nowIso()
  const claimedDates = new Set<string>()

  for (const row of rows) {
    if (row.occurrenceDate === null) continue
    if (!inScope(row) || occursOn(schedule, row.occurrenceDate)) {
      claimedDates.add(row.occurrenceDate)
    } else if (isUsed(row)) {
      tx.update(eventInstances)
        .set({ occurrenceDate: null, updatedAt: now })
        .where(eq(eventInstances.id, row.id))
        .run()
      change.detached++
    } else {
      tx.delete(eventInstances).where(eq(eventInstances.id, row.id)).run()
      change.removed++
    }
  }

  for (const row of rows) {
    if (row.occurrenceDate !== null || !inScope(row)) continue
    if (claimedDates.has(row.date) || !occursOn(schedule, row.date)) continue
    tx.update(eventInstances)
      .set({ occurrenceDate: row.date, updatedAt: now })
      .where(eq(eventInstances.id, row.id))
      .run()
    claimedDates.add(row.date)
    change.reattached++
  }

  const materializeFrom = cutoff === null ? schedule.startDate : maxDate(schedule.startDate, cutoff)
  tx.update(events).set({ materializeFrom }).where(eq(events.id, eventId)).run()
  return change
}

const summaryColumns = {
  id: eventInstances.id,
  eventId: eventInstances.eventId,
  eventName: events.name,
  date: eventInstances.date,
  startTime: events.startTime,
  skipped: eventInstances.skipped,
  occurrenceDate: eventInstances.occurrenceDate,
  notes: eventInstances.notes
}

type SummaryRow = {
  id: string
  eventId: string
  eventName: string
  date: string
  startTime: string | null
  skipped: boolean
  occurrenceDate: string | null
  notes: string
}

function loadLineups(db: Executor, instanceIds: string[]): Map<string, LineupEntry[]> {
  const lineups = new Map<string, LineupEntry[]>()
  for (const batch of chunk(instanceIds, 500)) {
    const rows = db
      .select({
        instanceId: instanceAssignments.instanceId,
        memberId: members.id,
        memberName: members.name,
        roleId: roles.id,
        roleName: roles.name
      })
      .from(instanceAssignments)
      .innerJoin(members, eq(members.id, instanceAssignments.memberId))
      .innerJoin(roles, eq(roles.id, instanceAssignments.roleId))
      .where(inArray(instanceAssignments.instanceId, batch))
      .orderBy(asc(sql`lower(${members.name})`), asc(roles.sortOrder), asc(roles.name))
      .all()

    for (const row of rows) {
      const lineup = lineups.get(row.instanceId) ?? []
      let entry = lineup.find((candidate) => candidate.memberId === row.memberId)
      if (!entry) {
        entry = { memberId: row.memberId, memberName: row.memberName, roles: [] }
        lineup.push(entry)
      }
      entry.roles.push({ roleId: row.roleId, roleName: row.roleName })
      lineups.set(row.instanceId, lineup)
    }
  }
  return lineups
}

function loadSongCounts(db: Executor, instanceIds: string[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const batch of chunk(instanceIds, 500)) {
    db.select({ instanceId: instanceSongs.instanceId, songCount: count() })
      .from(instanceSongs)
      .where(inArray(instanceSongs.instanceId, batch))
      .groupBy(instanceSongs.instanceId)
      .all()
      .forEach((row) => counts.set(row.instanceId, row.songCount))
  }
  return counts
}

function summarize(db: Executor, rows: SummaryRow[]): InstanceSummary[] {
  const ids = rows.map((row) => row.id)
  const lineups = loadLineups(db, ids)
  const songCounts = loadSongCounts(db, ids)
  return rows.map((row) => ({
    id: row.id,
    eventId: row.eventId,
    eventName: row.eventName,
    date: row.date,
    startTime: row.startTime,
    skipped: row.skipped,
    detached: row.occurrenceDate === null,
    lineup: lineups.get(row.id) ?? [],
    songCount: songCounts.get(row.id) ?? 0,
    hasNotes: row.notes.trim() !== ''
  }))
}

export function listInstances(db: AppDb, range: InstanceRange): InstanceSummary[] {
  db.transaction((tx) => ensureOccurrences(tx, range.from, range.to, range.eventId))
  const rows = db
    .select(summaryColumns)
    .from(eventInstances)
    .innerJoin(events, eq(events.id, eventInstances.eventId))
    .where(
      and(
        gte(eventInstances.date, range.from),
        lte(eventInstances.date, range.to),
        range.eventId ? eq(eventInstances.eventId, range.eventId) : undefined
      )
    )
    .orderBy(asc(eventInstances.date), asc(events.startTime), asc(sql`lower(${events.name})`))
    .all()
  return summarize(db, rows)
}

export function getInstance(db: AppDb, instanceId: string): InstanceDetail {
  const row = db
    .select(summaryColumns)
    .from(eventInstances)
    .innerJoin(events, eq(events.id, eventInstances.eventId))
    .where(eq(eventInstances.id, instanceId))
    .get()
  if (!row) throw notFound('Event date')

  const setlist: SetlistItem[] = db
    .select({
      id: instanceSongs.id,
      songId: songs.id,
      title: songs.title,
      artist: songs.artist,
      position: instanceSongs.position
    })
    .from(instanceSongs)
    .innerJoin(songs, eq(songs.id, instanceSongs.songId))
    .where(eq(instanceSongs.instanceId, instanceId))
    .orderBy(asc(instanceSongs.position))
    .all()

  return { ...summarize(db, [row])[0], notes: row.notes, setlist }
}

export function assertInstanceExists(db: Executor, instanceId: string): void {
  const row = db
    .select({ id: eventInstances.id })
    .from(eventInstances)
    .where(eq(eventInstances.id, instanceId))
    .get()
  if (!row) throw notFound('Event date')
}

export function touchInstance(db: Executor, instanceId: string): void {
  db.update(eventInstances)
    .set({ updatedAt: nowIso() })
    .where(eq(eventInstances.id, instanceId))
    .run()
}

export function setInstanceSkipped(db: AppDb, instanceId: string, skipped: boolean): void {
  const result = db
    .update(eventInstances)
    .set({ skipped, updatedAt: nowIso() })
    .where(eq(eventInstances.id, instanceId))
    .run()
  if (result.changes === 0) throw notFound('Event date')
}

export function setInstanceNotes(db: AppDb, instanceId: string, notes: string): void {
  const result = db
    .update(eventInstances)
    .set({ notes, updatedAt: nowIso() })
    .where(eq(eventInstances.id, instanceId))
    .run()
  if (result.changes === 0) throw notFound('Event date')
}
