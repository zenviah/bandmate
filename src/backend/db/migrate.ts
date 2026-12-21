import type Database from 'better-sqlite3'
import { ApiError } from '@shared/errors'

// Migrations are the SQL files drizzle-kit generates in ./migrations. They are bundled into the
// app at build time, applied in filename order, and tracked with SQLite's built-in
// PRAGMA user_version (= number of migrations applied).

const migrationFiles = import.meta.glob<string>('./migrations/*.sql', {
  query: '?raw',
  import: 'default',
  eager: true
})

interface Migration {
  name: string
  statements: string[]
}

const MIGRATIONS: Migration[] = Object.entries(migrationFiles)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([path, sql]) => ({
    name: path.slice(path.lastIndexOf('/') + 1),
    statements: sql
      .split('--> statement-breakpoint')
      .map((statement) => statement.trim())
      .filter((statement) => statement.length > 0)
  }))

export const LATEST_SCHEMA_VERSION = MIGRATIONS.length

export function getSchemaVersion(sqlite: Database.Database): number {
  return sqlite.pragma('user_version', { simple: true }) as number
}

export function migrate(sqlite: Database.Database): void {
  const current = getSchemaVersion(sqlite)
  if (current > LATEST_SCHEMA_VERSION) {
    throw new ApiError(
      'NEWER_VERSION',
      'This project was saved by a newer version of Bandmate. Please update Bandmate to open it.'
    )
  }
  if (current === LATEST_SCHEMA_VERSION) return

  // SQLite's recommended procedure for schema changes: foreign keys off (this pragma has no
  // effect inside a transaction), change the schema in a transaction, verify, switch them back on.
  sqlite.pragma('foreign_keys = OFF')
  try {
    for (let version = current; version < LATEST_SCHEMA_VERSION; version++) {
      const migration = MIGRATIONS[version]
      sqlite.transaction(() => {
        for (const statement of migration.statements) sqlite.exec(statement)
        const problems = sqlite.pragma('foreign_key_check') as unknown[]
        if (problems.length > 0) {
          throw new Error(
            `Migration ${migration.name} left ${problems.length} broken foreign key reference(s)`
          )
        }
        sqlite.pragma(`user_version = ${version + 1}`)
      })()
    }
  } finally {
    sqlite.pragma('foreign_keys = ON')
  }
}
