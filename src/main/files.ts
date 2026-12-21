import { app, dialog, shell, type BrowserWindow } from 'electron'
import { mkdirSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { FilesApi } from '@shared/api'
import { ApiError } from '@shared/errors'
import { safeFileName } from '@shared/files'
import type { AppDb } from '@backend/db/connection'
import { getAttachmentContent } from '@backend/services/attachments'

/** The desktop implementation of `files`: attachments leave the project file via the OS. */
export function createFilesApi(
  getDb: () => AppDb,
  getWindow: () => BrowserWindow | null
): FilesApi {
  return {
    async openAttachment(attachmentId) {
      const content = getAttachmentContent(getDb(), attachmentId)
      // Each attachment gets its own temp folder so files with the same name never collide.
      const folder = join(app.getPath('temp'), 'bandmate-attachments', attachmentId)
      mkdirSync(folder, { recursive: true })
      const file = join(folder, safeFileName(content.fileName))
      await writeFile(file, content.data)
      const error = await shell.openPath(file)
      if (error) throw new ApiError('IO', `Could not open "${content.fileName}": ${error}`)
    },

    async saveAttachmentAs(attachmentId) {
      const content = getAttachmentContent(getDb(), attachmentId)
      const options = {
        title: 'Save a copy of the attachment',
        defaultPath: join(app.getPath('downloads'), safeFileName(content.fileName))
      }
      const window = getWindow()
      const result = window
        ? await dialog.showSaveDialog(window, options)
        : await dialog.showSaveDialog(options)
      if (result.canceled || !result.filePath) return false
      await writeFile(result.filePath, content.data)
      return true
    }
  }
}
