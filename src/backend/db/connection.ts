import type Database from 'better-sqlite3'
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'
import * as schema from './schema'

export type AppDb = BetterSQLite3Database<typeof schema> & { $client: Database.Database }

/** A database handle or an open transaction: anything queries can run against. */
export type Executor = AppDb | Parameters<Parameters<AppDb['transaction']>[0]>[0]

export function wrapConnection(sqlite: Database.Database): AppDb {
  // SQLite only enforces foreign keys (and ON DELETE CASCADE) when asked, per connection.
  sqlite.pragma('foreign_keys = ON')
  return drizzle({ client: sqlite, schema })
}
