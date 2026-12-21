import { asc, eq, sql } from 'drizzle-orm'
import { normalizeRecurrence, sameSchedule, type Schedule } from '@shared/recurrence'
import type { EventInput } from '@shared/schemas'
import type { BandEvent, EventUpdateResult, ScheduleChange } from '@shared/types'
import type { AppDb, Executor } from '../db/connection'
import { events } from '../db/schema'
import { newId, notFound, nowIso } from '../util'
import { reconcileSchedule } from './instances'

function toEvent(row: typeof events.$inferSelect): BandEvent {
  return {
    id: row.id,
    name: row.name,
    startDate: row.startDate,
    startTime: row.startTime,
    recurrence: row.recurrence ?? null
  }
}

function getEventRow(db: Executor, eventId: string): typeof events.$inferSelect {
  const row = db.select().from(events).where(eq(events.id, eventId)).get()
  if (!row) throw notFound('Event')
  return row
}

export function listEvents(db: AppDb): BandEvent[] {
  return db
    .select()
    .from(events)
    .orderBy(asc(sql`lower(${events.name})`))
    .all()
    .map(toEvent)
}

export function getEvent(db: Executor, eventId: string): BandEvent {
  return toEvent(getEventRow(db, eventId))
}

export function createEvent(db: AppDb, input: EventInput): BandEvent {
  const id = newId()
  const now = nowIso()
  db.insert(events)
    .values({
      id,
      name: input.name,
      startDate: input.startDate,
      startTime: input.startTime,
      recurrence: normalizeRecurrence(input.startDate, input.recurrence),
      materializeFrom: input.startDate,
      createdAt: now,
      updatedAt: now
    })
    .run()
  return getEvent(db, id)
}

/**
 * Updates an event. If its schedule changed, its existing dates are reconciled with the new
 * schedule (see reconcileSchedule); `today` is the client's local date.
 */
export function updateEvent(
  db: AppDb,
  eventId: string,
  input: EventInput,
  today: string
): EventUpdateResult {
  const change = db.transaction((tx): ScheduleChange => {
    const existing = getEventRow(tx, eventId)
    const recurrence = normalizeRecurrence(input.startDate, input.recurrence)
    tx.update(events)
      .set({
        name: input.name,
        startDate: input.startDate,
        startTime: input.startTime,
        recurrence,
        updatedAt: nowIso()
      })
      .where(eq(events.id, eventId))
      .run()

    const before: Schedule = {
      startDate: existing.startDate,
      recurrence: existing.recurrence ?? null
    }
    const after: Schedule = { startDate: input.startDate, recurrence }
    if (sameSchedule(before, after)) return { removed: 0, detached: 0, reattached: 0 }
    return reconcileSchedule(tx, eventId, after, today)
  })
  return { event: getEvent(db, eventId), change }
}

/** Cascades: deletes every date of the event with its lineups, setlists and notes. */
export function deleteEvent(db: AppDb, eventId: string): void {
  const result = db.delete(events).where(eq(events.id, eventId)).run()
  if (result.changes === 0) throw notFound('Event')
}
