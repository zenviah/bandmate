import { asc, count, eq, sql } from 'drizzle-orm'
import type { SongInput } from '@shared/schemas'
import type { Song, SongSummary } from '@shared/types'
import type { AppDb, Executor } from '../db/connection'
import { attachments, songs } from '../db/schema'
import { newId, notFound, nowIso } from '../util'

function emptyToNull(value: string | null): string | null {
  return value && value.trim() !== '' ? value.trim() : null
}

export function listSongs(db: AppDb): SongSummary[] {
  return db
    .select({
      id: songs.id,
      title: songs.title,
      artist: songs.artist,
      attachmentCount: count(attachments.id)
    })
    .from(songs)
    .leftJoin(attachments, eq(attachments.songId, songs.id))
    .groupBy(songs.id)
    .orderBy(asc(sql`lower(${songs.title})`))
    .all()
}

export function getSong(db: Executor, songId: string): Song {
  const row = db
    .select({ id: songs.id, title: songs.title, artist: songs.artist, lyrics: songs.lyrics })
    .from(songs)
    .where(eq(songs.id, songId))
    .get()
  if (!row) throw notFound('Song')
  return row
}

export function createSong(db: AppDb, input: SongInput): Song {
  const id = newId()
  const now = nowIso()
  db.insert(songs)
    .values({
      id,
      title: input.title,
      artist: emptyToNull(input.artist),
      lyrics: input.lyrics,
      createdAt: now,
      updatedAt: now
    })
    .run()
  return getSong(db, id)
}

export function updateSong(db: AppDb, songId: string, input: SongInput): Song {
  const result = db
    .update(songs)
    .set({
      title: input.title,
      artist: emptyToNull(input.artist),
      lyrics: input.lyrics,
      updatedAt: nowIso()
    })
    .where(eq(songs.id, songId))
    .run()
  if (result.changes === 0) throw notFound('Song')
  return getSong(db, songId)
}

/** Cascades: deletes its attachments and removes it from setlists. */
export function deleteSong(db: AppDb, songId: string): void {
  const result = db.delete(songs).where(eq(songs.id, songId)).run()
  if (result.changes === 0) throw notFound('Song')
}
