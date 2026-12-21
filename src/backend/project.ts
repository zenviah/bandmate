import Database from 'better-sqlite3'
import { eq } from 'drizzle-orm'
import { copyFileSync } from 'node:fs'
import { basename, extname } from 'node:path'
import { ApiError } from '@shared/errors'
import { wrapConnection, type AppDb } from './db/connection'
import { getSchemaVersion, LATEST_SCHEMA_VERSION, migrate } from './db/migrate'
import { projectInfo, roles } from './db/schema'
import { newId, nowIso } from './util'

/** "BNDM" — written to PRAGMA application_id so a .bandmate file can be recognised. */
export const APPLICATION_ID = 0x424e444d

/** Roles every new project starts with; the user can rename or delete them. */
export const DEFAULT_ROLES = [
  'Worship Leader',
  'Vocals',
  'Acoustic Guitar',
  'Electric Guitar',
  'Bass',
  'Drums',
  'Keys',
  'Sound',
  'Projection'
]

export interface OpenedProject {
  db: AppDb
  name: string
}

function initialize(sqlite: Database.Database, name: string): AppDb {
  sqlite.pragma(`application_id = ${APPLICATION_ID}`)
  migrate(sqlite)
  const db = wrapConnection(sqlite)
  const now = nowIso()
  db.transaction((tx) => {
    tx.insert(projectInfo).values({ id: 1, name, createdAt: now, updatedAt: now }).run()
    tx.insert(roles)
      .values(
        DEFAULT_ROLES.map((roleName, index) => ({
          id: newId(),
          name: roleName,
          sortOrder: index,
          createdAt: now,
          updatedAt: now
        }))
      )
      .run()
  })
  return db
}

/** Creates a new project file. The caller must make sure the file does not already exist. */
export function createProjectFile(filename: string, name: string): OpenedProject {
  const sqlite = new Database(filename)
  try {
    return { db: initialize(sqlite, name), name }
  } catch (error) {
    sqlite.close()
    throw error
  }
}

/** An in-memory project, used by tests. */
export function createMemoryProject(name = 'Test project'): AppDb {
  return initialize(new Database(':memory:'), name)
}

/**
 * Opens an existing project file. Files from an older version of Bandmate are backed up
 * (<file>.v<N>.bak) and then upgraded; files from a newer version are refused.
 */
export function openProjectFile(filename: string): OpenedProject {
  let sqlite: Database.Database
  try {
    sqlite = new Database(filename, { fileMustExist: true })
  } catch (error) {
    throw new ApiError('IO', `Could not open the file: ${(error as Error).message}`)
  }

  try {
    let applicationId: number
    try {
      applicationId = sqlite.pragma('application_id', { simple: true }) as number
    } catch {
      throw new ApiError('NOT_A_PROJECT', 'This file is not a Bandmate project.')
    }
    if (applicationId !== APPLICATION_ID) {
      throw new ApiError('NOT_A_PROJECT', 'This file is not a Bandmate project.')
    }

    const version = getSchemaVersion(sqlite)
    if (version < LATEST_SCHEMA_VERSION) {
      copyFileSync(filename, `${filename}.v${version}.bak`)
    }
    migrate(sqlite)

    const db = wrapConnection(sqlite)
    const info = db.select().from(projectInfo).where(eq(projectInfo.id, 1)).get()
    return { db, name: info?.name ?? basename(filename, extname(filename)) }
  } catch (error) {
    sqlite.close()
    throw error
  }
}
