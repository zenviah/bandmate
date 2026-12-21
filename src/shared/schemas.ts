import { z } from 'zod'
import type { ApiArgs, ApiMethod } from './api'
import { MAX_INSTANCE_RANGE_DAYS } from './constants'
import { daysBetween } from './dates'

// Input schemas for every BandmateApi method. They are the single source of truth for input types
// (z.infer) and are enforced by the backend before any handler runs — the UI is never trusted.

export const IdSchema = z.uuid()
export const IsoDateSchema = z.iso.date()
export const TimeOfDaySchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use a 24-hour time such as 09:30')

const NameSchema = z.string().trim().min(1, 'Required').max(200, 'Too long (200 characters max)')
const OptionalNumberSchema = z.number().nullable()

export const CreateProjectSchema = z.object({ name: NameSchema })
export const OpenProjectSchema = z.object({ path: z.string().min(1).optional() })

export const RoleInputSchema = z.object({ name: NameSchema })

export const MemberInputSchema = z.object({
  name: NameSchema,
  frequency: OptionalNumberSchema,
  roles: z.array(z.object({ roleId: IdSchema, proficiency: OptionalNumberSchema })).max(200)
})

export const SongInputSchema = z.object({
  title: NameSchema,
  artist: z.string().trim().max(200).nullable(),
  lyrics: z.string().max(200_000)
})

export const FileUploadSchema = z.object({
  name: z.string().min(1).max(255),
  mimeType: z.string().max(255),
  data: z.instanceof(Uint8Array)
})

export const WeekdaySchema = z.enum(['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'])

export const RecurrenceSchema = z.object({
  freq: z.enum(['daily', 'weekly', 'monthly']),
  /** Repeat every N days/weeks/months. */
  interval: z.number().int().min(1).max(99),
  /** Weekly only: which days of the week (defaults to the start date's weekday). */
  weekdays: z.array(WeekdaySchema).min(1).max(7).optional(),
  /** Monthly only: the day of month, or the nth / last weekday, both taken from the start date. */
  monthlyBy: z.enum(['dayOfMonth', 'nthWeekday', 'lastWeekday']).optional(),
  /** Last possible date (inclusive); null or absent = repeats forever. */
  until: IsoDateSchema.nullable().optional()
})

export const EventInputSchema = z
  .object({
    name: NameSchema,
    startDate: IsoDateSchema,
    startTime: TimeOfDaySchema.nullable(),
    /** null = a one-off event on startDate. */
    recurrence: RecurrenceSchema.nullable()
  })
  .refine((e) => !e.recurrence?.until || e.recurrence.until >= e.startDate, {
    message: 'The end date must be on or after the start date',
    path: ['recurrence', 'until']
  })

export const InstanceRangeSchema = z
  .object({ from: IsoDateSchema, to: IsoDateSchema, eventId: IdSchema.optional() })
  .refine((r) => r.from <= r.to, { message: '"from" must not be after "to"' })
  .refine((r) => daysBetween(r.from, r.to) <= MAX_INSTANCE_RANGE_DAYS, {
    message: `Ranges are limited to ${MAX_INSTANCE_RANGE_DAYS} days`
  })

export const TodaySchema = z.object({ today: IsoDateSchema })
export const MoveDirectionSchema = z.enum(['up', 'down'])

export type CreateProjectInput = z.infer<typeof CreateProjectSchema>
export type OpenProjectInput = z.infer<typeof OpenProjectSchema>
export type RoleInput = z.infer<typeof RoleInputSchema>
export type MemberInput = z.infer<typeof MemberInputSchema>
export type SongInput = z.infer<typeof SongInputSchema>
export type FileUpload = z.infer<typeof FileUploadSchema>
export type Recurrence = z.infer<typeof RecurrenceSchema>
export type EventInput = z.infer<typeof EventInputSchema>
export type InstanceRange = z.infer<typeof InstanceRangeSchema>
export type TodayInput = z.infer<typeof TodaySchema>
export type MoveDirection = z.infer<typeof MoveDirectionSchema>

const none = z.tuple([])

/**
 * Every API method and the schema for its argument list. This map *is* the list of methods:
 * the IPC client is generated from it, the main-process dispatcher rejects anything not in it,
 * and `satisfies` makes TypeScript check it against the BandmateApi interface.
 */
export const apiInputSchemas = {
  'projects.listRecent': none,
  'projects.create': z.tuple([CreateProjectSchema]),
  'projects.open': z.tuple([OpenProjectSchema]),
  'projects.close': none,
  'projects.current': none,

  'files.openAttachment': z.tuple([IdSchema]),
  'files.saveAttachmentAs': z.tuple([IdSchema]),

  'roles.list': none,
  'roles.create': z.tuple([RoleInputSchema]),
  'roles.update': z.tuple([IdSchema, RoleInputSchema]),
  'roles.delete': z.tuple([IdSchema]),

  'members.list': none,
  'members.get': z.tuple([IdSchema]),
  'members.create': z.tuple([MemberInputSchema]),
  'members.update': z.tuple([IdSchema, MemberInputSchema]),
  'members.delete': z.tuple([IdSchema]),

  'songs.list': none,
  'songs.get': z.tuple([IdSchema]),
  'songs.create': z.tuple([SongInputSchema]),
  'songs.update': z.tuple([IdSchema, SongInputSchema]),
  'songs.delete': z.tuple([IdSchema]),

  'attachments.list': z.tuple([IdSchema]),
  'attachments.add': z.tuple([IdSchema, z.array(FileUploadSchema).min(1).max(20)]),
  'attachments.getContent': z.tuple([IdSchema]),
  'attachments.delete': z.tuple([IdSchema]),

  'events.list': none,
  'events.get': z.tuple([IdSchema]),
  'events.create': z.tuple([EventInputSchema]),
  'events.update': z.tuple([IdSchema, EventInputSchema, TodaySchema]),
  'events.delete': z.tuple([IdSchema]),

  'instances.list': z.tuple([InstanceRangeSchema]),
  'instances.get': z.tuple([IdSchema]),
  'instances.setSkipped': z.tuple([IdSchema, z.boolean()]),
  'instances.setNotes': z.tuple([IdSchema, z.string().max(100_000)]),

  'lineup.setMemberRoles': z.tuple([IdSchema, IdSchema, z.array(IdSchema).max(100)]),

  'setlist.add': z.tuple([IdSchema, IdSchema]),
  'setlist.move': z.tuple([IdSchema, MoveDirectionSchema]),
  'setlist.remove': z.tuple([IdSchema])
} satisfies { [M in ApiMethod]: z.ZodType<ApiArgs<M>> }

export const API_METHODS = Object.keys(apiInputSchemas) as ApiMethod[]

export function isApiMethod(method: string): method is ApiMethod {
  return Object.hasOwn(apiInputSchemas, method)
}

export function describeValidationError(error: z.ZodError): string {
  return error.issues
    .map((issue) => {
      const path = issue.path.filter((part) => typeof part !== 'number' || part > 0).join('.')
      return path ? `${path}: ${issue.message}` : issue.message
    })
    .join('; ')
}
