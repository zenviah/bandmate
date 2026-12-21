import { asc, eq } from 'drizzle-orm'
import { MAX_ATTACHMENT_BYTES } from '@shared/constants'
import { ApiError } from '@shared/errors'
import { formatFileSize, safeFileName } from '@shared/files'
import type { FileUpload } from '@shared/schemas'
import type { Attachment, AttachmentContent } from '@shared/types'
import type { AppDb } from '../db/connection'
import { attachmentData, attachments, songs } from '../db/schema'
import { newId, notFound, nowIso } from '../util'

function toAttachment(row: typeof attachments.$inferSelect): Attachment {
  return {
    id: row.id,
    songId: row.songId,
    fileName: row.fileName,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    createdAt: row.createdAt
  }
}

function assertSongExists(db: AppDb, songId: string): void {
  if (!db.select({ id: songs.id }).from(songs).where(eq(songs.id, songId)).get()) {
    throw notFound('Song')
  }
}

export function listAttachments(db: AppDb, songId: string): Attachment[] {
  assertSongExists(db, songId)
  return db
    .select()
    .from(attachments)
    .where(eq(attachments.songId, songId))
    .orderBy(asc(attachments.createdAt), asc(attachments.fileName))
    .all()
    .map(toAttachment)
}

/** Stores the files inside the project file. */
export function addAttachments(db: AppDb, songId: string, files: FileUpload[]): Attachment[] {
  assertSongExists(db, songId)
  for (const file of files) {
    if (file.data.byteLength > MAX_ATTACHMENT_BYTES) {
      throw new ApiError(
        'TOO_LARGE',
        `"${file.name}" is too large (limit ${formatFileSize(MAX_ATTACHMENT_BYTES)}).`
      )
    }
  }

  const now = nowIso()
  const rows = files.map((file) => ({
    id: newId(),
    songId,
    fileName: safeFileName(file.name),
    mimeType: file.mimeType || 'application/octet-stream',
    sizeBytes: file.data.byteLength,
    createdAt: now
  }))
  db.transaction((tx) => {
    rows.forEach((row, index) => {
      const { data } = files[index]
      tx.insert(attachments).values(row).run()
      tx.insert(attachmentData)
        .values({
          attachmentId: row.id,
          data: Buffer.from(data.buffer, data.byteOffset, data.byteLength)
        })
        .run()
    })
    tx.update(songs).set({ updatedAt: now }).where(eq(songs.id, songId)).run()
  })
  return rows.map(toAttachment)
}

export function getAttachmentContent(db: AppDb, attachmentId: string): AttachmentContent {
  const row = db
    .select({
      fileName: attachments.fileName,
      mimeType: attachments.mimeType,
      data: attachmentData.data
    })
    .from(attachments)
    .innerJoin(attachmentData, eq(attachmentData.attachmentId, attachments.id))
    .where(eq(attachments.id, attachmentId))
    .get()
  if (!row) throw notFound('Attachment')
  return { fileName: row.fileName, mimeType: row.mimeType, data: new Uint8Array(row.data) }
}

export function deleteAttachment(db: AppDb, attachmentId: string): void {
  const result = db.delete(attachments).where(eq(attachments.id, attachmentId)).run()
  if (result.changes === 0) throw notFound('Attachment')
}
