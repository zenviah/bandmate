import { app, dialog, type BrowserWindow, type FileFilter } from 'electron'
import { existsSync, rmSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'
import type { ProjectsApi } from '@shared/api'
import { PROJECT_FILE_EXTENSION } from '@shared/constants'
import { ApiError } from '@shared/errors'
import { safeFileName } from '@shared/files'
import type { ProjectInfo } from '@shared/types'
import type { AppDb } from '@backend/db/connection'
import { createProjectFile, openProjectFile } from '@backend/project'
import type { RecentProjects } from './recentProjects'

const FILE_FILTERS: FileFilter[] = [
  { name: 'Bandmate project', extensions: [PROJECT_FILE_EXTENSION] }
]

interface OpenProject extends ProjectInfo {
  db: AppDb
}

/**
 * The desktop implementation of `projects`: one .bandmate file open at a time, chosen with the
 * native Save/Open dialogs. Changes are written to the file immediately, so there is no Save.
 */
export class ProjectSession {
  private current: OpenProject | null = null

  constructor(
    private readonly recent: RecentProjects,
    private readonly getWindow: () => BrowserWindow | null
  ) {}

  /** The open project's database; throws NO_PROJECT when nothing is open. */
  readonly getDb = (): AppDb => {
    if (!this.current) throw new ApiError('NO_PROJECT', 'No project is open.')
    return this.current.db
  }

  readonly api: ProjectsApi = {
    listRecent: async () => this.recent.list(),
    create: async ({ name }) => this.create(name),
    open: async ({ path }) => this.open(path),
    close: async () => this.close(),
    current: async () => this.info()
  }

  info(): ProjectInfo | null {
    return this.current ? { path: this.current.path, name: this.current.name } : null
  }

  close(): void {
    if (!this.current) return
    try {
      this.current.db.$client.close()
    } catch (error) {
      console.warn('[bandmate] error while closing the project:', error)
    }
    this.current = null
  }

  private async create(name: string): Promise<ProjectInfo | null> {
    const window = this.getWindow()
    const options = {
      title: 'Create a new Bandmate project',
      buttonLabel: 'Create',
      defaultPath: join(
        app.getPath('documents'),
        `${safeFileName(name)}.${PROJECT_FILE_EXTENSION}`
      ),
      filters: FILE_FILTERS,
      properties: ['createDirectory', 'showOverwriteConfirmation'] as Array<
        'createDirectory' | 'showOverwriteConfirmation'
      >
    }
    const result = window
      ? await dialog.showSaveDialog(window, options)
      : await dialog.showSaveDialog(options)
    if (result.canceled || !result.filePath) return null

    let path = resolve(result.filePath)
    if (extname(path).toLowerCase() !== `.${PROJECT_FILE_EXTENSION}`) {
      path += `.${PROJECT_FILE_EXTENSION}`
    }
    if (this.current?.path === path) this.close()
    // The dialog has already asked the user to confirm replacing an existing file.
    if (existsSync(path)) rmSync(path)

    const { db } = createProjectFile(path, name)
    return this.setCurrent({ path, name, db })
  }

  private async open(requestedPath?: string): Promise<ProjectInfo | null> {
    let path = requestedPath
    if (!path) {
      const window = this.getWindow()
      const options = {
        title: 'Open a Bandmate project',
        filters: FILE_FILTERS,
        properties: ['openFile'] as Array<'openFile'>
      }
      const result = window
        ? await dialog.showOpenDialog(window, options)
        : await dialog.showOpenDialog(options)
      if (result.canceled || result.filePaths.length === 0) return null
      path = result.filePaths[0]
    }
    path = resolve(path)
    if (this.current?.path === path) return this.info()
    if (!existsSync(path)) throw new ApiError('IO', `The file ${path} no longer exists.`)

    const { db, name } = openProjectFile(path)
    return this.setCurrent({ path, name, db })
  }

  private setCurrent(project: OpenProject): ProjectInfo {
    this.close()
    this.current = project
    this.recent.add({ path: project.path, name: project.name })
    return { path: project.path, name: project.name }
  }
}
