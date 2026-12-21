import type { DataApi } from '@shared/api'
import type { AppDb } from './db/connection'
import {
  addAttachments,
  deleteAttachment,
  getAttachmentContent,
  listAttachments
} from './services/attachments'
import { createEvent, deleteEvent, getEvent, listEvents, updateEvent } from './services/events'
import {
  getInstance,
  listInstances,
  setInstanceNotes,
  setInstanceSkipped
} from './services/instances'
import { setMemberRoles } from './services/lineup'
import {
  createMember,
  deleteMember,
  getMember,
  listMembers,
  updateMember
} from './services/members'
import { createRole, deleteRole, listRoles, updateRole } from './services/roles'
import { addToSetlist, moveSetlistItem, removeFromSetlist } from './services/setlist'
import { createSong, deleteSong, getSong, listSongs, updateSong } from './services/songs'

/**
 * The portable half of BandmateApi: all data operations, implemented against a SQLite database.
 * It has no Electron dependency, so a future web server could host it unchanged.
 * `getDb` returns the open project's database (and throws if no project is open).
 */
export function createDataApi(getDb: () => AppDb): DataApi {
  return {
    roles: {
      list: async () => listRoles(getDb()),
      create: async (input) => createRole(getDb(), input),
      update: async (roleId, input) => updateRole(getDb(), roleId, input),
      delete: async (roleId) => deleteRole(getDb(), roleId)
    },
    members: {
      list: async () => listMembers(getDb()),
      get: async (memberId) => getMember(getDb(), memberId),
      create: async (input) => createMember(getDb(), input),
      update: async (memberId, input) => updateMember(getDb(), memberId, input),
      delete: async (memberId) => deleteMember(getDb(), memberId)
    },
    songs: {
      list: async () => listSongs(getDb()),
      get: async (songId) => getSong(getDb(), songId),
      create: async (input) => createSong(getDb(), input),
      update: async (songId, input) => updateSong(getDb(), songId, input),
      delete: async (songId) => deleteSong(getDb(), songId)
    },
    attachments: {
      list: async (songId) => listAttachments(getDb(), songId),
      add: async (songId, files) => addAttachments(getDb(), songId, files),
      getContent: async (attachmentId) => getAttachmentContent(getDb(), attachmentId),
      delete: async (attachmentId) => deleteAttachment(getDb(), attachmentId)
    },
    events: {
      list: async () => listEvents(getDb()),
      get: async (eventId) => getEvent(getDb(), eventId),
      create: async (input) => createEvent(getDb(), input),
      update: async (eventId, input, { today }) => updateEvent(getDb(), eventId, input, today),
      delete: async (eventId) => deleteEvent(getDb(), eventId)
    },
    instances: {
      list: async (range) => listInstances(getDb(), range),
      get: async (instanceId) => getInstance(getDb(), instanceId),
      setSkipped: async (instanceId, skipped) => setInstanceSkipped(getDb(), instanceId, skipped),
      setNotes: async (instanceId, notes) => setInstanceNotes(getDb(), instanceId, notes)
    },
    lineup: {
      setMemberRoles: async (instanceId, memberId, roleIds) =>
        setMemberRoles(getDb(), instanceId, memberId, roleIds)
    },
    setlist: {
      add: async (instanceId, songId) => addToSetlist(getDb(), instanceId, songId),
      move: async (itemId, direction) => moveSetlistItem(getDb(), itemId, direction),
      remove: async (itemId) => removeFromSetlist(getDb(), itemId)
    }
  }
}
