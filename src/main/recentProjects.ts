import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import type { RecentProject } from '@shared/types'

const MAX_RECENT = 10

/** The recently opened project files, kept as JSON in the app's user-data folder. */
export class RecentProjects {
  constructor(private readonly file: string) {}

  /** Most recent first; files that no longer exist are left out. */
  list(): RecentProject[] {
    return this.read().filter((entry) => existsSync(entry.path))
  }

  add(entry: { path: string; name: string }): void {
    const others = this.read().filter((existing) => existing.path !== entry.path)
    this.write(
      [{ ...entry, lastOpenedAt: new Date().toISOString() }, ...others].slice(0, MAX_RECENT)
    )
  }

  private read(): RecentProject[] {
    try {
      const parsed: unknown = JSON.parse(readFileSync(this.file, 'utf8'))
      return Array.isArray(parsed)
        ? parsed.filter(
            (entry): entry is RecentProject =>
              typeof entry?.path === 'string' &&
              typeof entry?.name === 'string' &&
              typeof entry?.lastOpenedAt === 'string'
          )
        : []
    } catch {
      return []
    }
  }

  private write(entries: RecentProject[]): void {
    try {
      mkdirSync(dirname(this.file), { recursive: true })
      writeFileSync(this.file, JSON.stringify(entries, null, 2))
    } catch (error) {
      console.warn('[bandmate] could not save the recent projects list:', error)
    }
  }
}
