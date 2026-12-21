import type {
  CreateProjectInput,
  EventInput,
  FileUpload,
  InstanceRange,
  MemberInput,
  MoveDirection,
  OpenProjectInput,
  RoleInput,
  SongInput,
  TodayInput
} from './schemas'
import type {
  Attachment,
  AttachmentContent,
  BandEvent,
  EventUpdateResult,
  InstanceDetail,
  InstanceSummary,
  Member,
  ProjectInfo,
  RecentProject,
  Role,
  Song,
  SongSummary
} from './types'

/*
 * BandmateApi — the interface layer between the UI and everything else.
 *
 * The React UI only ever talks to an object implementing this interface (see
 * src/renderer/src/api). Today that object forwards calls over Electron IPC to the main process;
 * a web version would supply an implementation that calls an HTTP backend instead.
 *
 * `projects` and `files` are platform namespaces (native dialogs, files on disk, the OS).
 * Everything else is portable data access implemented by src/backend.
 */

export interface ProjectsApi {
  listRecent(): Promise<RecentProject[]>
  /** Desktop: asks where to save the new project file. Resolves null if cancelled. */
  create(input: CreateProjectInput): Promise<ProjectInfo | null>
  /** Desktop: without a path, shows the Open dialog. Resolves null if cancelled. */
  open(input: OpenProjectInput): Promise<ProjectInfo | null>
  close(): Promise<void>
  current(): Promise<ProjectInfo | null>
}

export interface FilesApi {
  /** Opens the attachment with the operating system's default app. */
  openAttachment(attachmentId: string): Promise<void>
  /** Saves a copy of the attachment. Resolves false if cancelled. */
  saveAttachmentAs(attachmentId: string): Promise<boolean>
}

export interface RolesApi {
  list(): Promise<Role[]>
  create(input: RoleInput): Promise<Role>
  update(roleId: string, input: RoleInput): Promise<Role>
  /** Also removes the role from members and lineups. */
  delete(roleId: string): Promise<void>
}

export interface MembersApi {
  list(): Promise<Member[]>
  get(memberId: string): Promise<Member>
  create(input: MemberInput): Promise<Member>
  /** Replaces the member's details and role list. */
  update(memberId: string, input: MemberInput): Promise<Member>
  /** Also removes the member from all lineups. */
  delete(memberId: string): Promise<void>
}

export interface SongsApi {
  list(): Promise<SongSummary[]>
  get(songId: string): Promise<Song>
  create(input: SongInput): Promise<Song>
  update(songId: string, input: SongInput): Promise<Song>
  /** Also deletes its attachments and removes it from setlists. */
  delete(songId: string): Promise<void>
}

export interface AttachmentsApi {
  list(songId: string): Promise<Attachment[]>
  add(songId: string, files: FileUpload[]): Promise<Attachment[]>
  getContent(attachmentId: string): Promise<AttachmentContent>
  delete(attachmentId: string): Promise<void>
}

export interface EventsApi {
  list(): Promise<BandEvent[]>
  get(eventId: string): Promise<BandEvent>
  create(input: EventInput): Promise<BandEvent>
  /**
   * `today` (the client's local date) decides which dates count as past: past dates are never
   * changed by a schedule edit.
   */
  update(eventId: string, input: EventInput, options: TodayInput): Promise<EventUpdateResult>
  /** Deletes the event and all of its dates, lineups, setlists and notes. */
  delete(eventId: string): Promise<void>
}

export interface InstancesApi {
  /** Dates (of all events, or one) between from and to inclusive, in date order. */
  list(range: InstanceRange): Promise<InstanceSummary[]>
  get(instanceId: string): Promise<InstanceDetail>
  setSkipped(instanceId: string, skipped: boolean): Promise<void>
  setNotes(instanceId: string, notes: string): Promise<void>
}

export interface LineupApi {
  /** Sets the roles a member plays on a date. An empty list removes them from the lineup. */
  setMemberRoles(instanceId: string, memberId: string, roleIds: string[]): Promise<void>
}

export interface SetlistApi {
  add(instanceId: string, songId: string): Promise<void>
  move(itemId: string, direction: MoveDirection): Promise<void>
  remove(itemId: string): Promise<void>
}

export interface BandmateApi {
  projects: ProjectsApi
  files: FilesApi
  roles: RolesApi
  members: MembersApi
  songs: SongsApi
  attachments: AttachmentsApi
  events: EventsApi
  instances: InstancesApi
  lineup: LineupApi
  setlist: SetlistApi
}

export type PlatformNamespace = 'projects' | 'files'
export type DataApi = Omit<BandmateApi, PlatformNamespace>

export type ApiNamespace = keyof BandmateApi

/** 'members.list', 'events.update', ... */
export type ApiMethod = {
  [N in ApiNamespace]: `${N}.${Extract<keyof BandmateApi[N], string>}`
}[ApiNamespace]

type MethodOf<M extends ApiMethod> = M extends `${infer N}.${infer F}`
  ? N extends ApiNamespace
    ? F extends keyof BandmateApi[N]
      ? BandmateApi[N][F]
      : never
    : never
  : never

export type ApiArgs<M extends ApiMethod> =
  MethodOf<M> extends (...args: infer A) => unknown ? A : never
