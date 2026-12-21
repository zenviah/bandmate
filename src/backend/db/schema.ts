import { sql } from 'drizzle-orm'
import {
  blob,
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex
} from 'drizzle-orm/sqlite-core'
// Relative, type-only import: drizzle-kit loads this file directly, without the app's aliases.
import type { Recurrence } from '../../shared/schemas'

// The tables inside a .bandmate project file. Ids are UUID strings so a project's data can later
// be merged into a shared (web) database without clashes. Dates are 'YYYY-MM-DD' text, times
// 'HH:MM' text, timestamps ISO-8601 text.
//
// After changing this file run `npm run db:generate` to create the next migration.

const timestamps = {
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull()
}

/** One row (id = 1) describing the project itself. */
export const projectInfo = sqliteTable('project_info', {
  id: integer('id').primaryKey(),
  name: text('name').notNull(),
  ...timestamps
})

/** Instruments and other roles (Vocals, Drums, Sound, ...). */
export const roles = sqliteTable(
  'roles',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    ...timestamps
  },
  (t) => [uniqueIndex('roles_name_unique').on(sql`lower(${t.name})`)]
)

export const members = sqliteTable('members', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  /** How often they would like to play: a plain number, no units. */
  frequency: real('frequency'),
  ...timestamps
})

/** The roles a member is willing to perform, each with a proficiency number. */
export const memberRoles = sqliteTable(
  'member_roles',
  {
    memberId: text('member_id')
      .notNull()
      .references(() => members.id, { onDelete: 'cascade' }),
    roleId: text('role_id')
      .notNull()
      .references(() => roles.id, { onDelete: 'cascade' }),
    proficiency: real('proficiency')
  },
  (t) => [
    primaryKey({ columns: [t.memberId, t.roleId] }),
    index('member_roles_role_idx').on(t.roleId)
  ]
)

export const songs = sqliteTable('songs', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  artist: text('artist'),
  lyrics: text('lyrics').notNull().default(''),
  ...timestamps
})

/** File metadata; the bytes live in attachment_data so listing never loads them. */
export const attachments = sqliteTable(
  'attachments',
  {
    id: text('id').primaryKey(),
    songId: text('song_id')
      .notNull()
      .references(() => songs.id, { onDelete: 'cascade' }),
    fileName: text('file_name').notNull(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    createdAt: text('created_at').notNull()
  },
  (t) => [index('attachments_song_idx').on(t.songId)]
)

export const attachmentData = sqliteTable('attachment_data', {
  attachmentId: text('attachment_id')
    .primaryKey()
    .references(() => attachments.id, { onDelete: 'cascade' }),
  data: blob('data', { mode: 'buffer' }).notNull()
})

/** An event such as "Sunday Service": one-off (recurrence null) or repeating. */
export const events = sqliteTable('events', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  startDate: text('start_date').notNull(),
  startTime: text('start_time'),
  recurrence: text('recurrence', { mode: 'json' }).$type<Recurrence>(),
  /**
   * Dates are only generated from the schedule on or after this day. Moves forward when the
   * schedule is edited, so past dates are never re-created under the new rule.
   */
  materializeFrom: text('materialize_from').notNull(),
  ...timestamps
})

/**
 * One date of an event. occurrence_date links it to the schedule (unique per event so it is
 * never generated twice); it is null for "detached" dates kept after a schedule change.
 */
export const eventInstances = sqliteTable(
  'event_instances',
  {
    id: text('id').primaryKey(),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    occurrenceDate: text('occurrence_date'),
    date: text('date').notNull(),
    skipped: integer('skipped', { mode: 'boolean' }).notNull().default(false),
    notes: text('notes').notNull().default(''),
    ...timestamps
  },
  (t) => [
    uniqueIndex('event_instances_occurrence_unique').on(t.eventId, t.occurrenceDate),
    index('event_instances_date_idx').on(t.date)
  ]
)

/** Who plays what on a date. One row per (member, role), so a member can hold several roles. */
export const instanceAssignments = sqliteTable(
  'instance_assignments',
  {
    instanceId: text('instance_id')
      .notNull()
      .references(() => eventInstances.id, { onDelete: 'cascade' }),
    memberId: text('member_id')
      .notNull()
      .references(() => members.id, { onDelete: 'cascade' }),
    roleId: text('role_id')
      .notNull()
      .references(() => roles.id, { onDelete: 'cascade' })
  },
  (t) => [
    primaryKey({ columns: [t.instanceId, t.memberId, t.roleId] }),
    index('instance_assignments_member_idx').on(t.memberId),
    index('instance_assignments_role_idx').on(t.roleId)
  ]
)

/** The ordered songs for a date. */
export const instanceSongs = sqliteTable(
  'instance_songs',
  {
    id: text('id').primaryKey(),
    instanceId: text('instance_id')
      .notNull()
      .references(() => eventInstances.id, { onDelete: 'cascade' }),
    songId: text('song_id')
      .notNull()
      .references(() => songs.id, { onDelete: 'cascade' }),
    position: integer('position').notNull()
  },
  (t) => [
    index('instance_songs_instance_idx').on(t.instanceId, t.position),
    index('instance_songs_song_idx').on(t.songId)
  ]
)
