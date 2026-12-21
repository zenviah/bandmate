import { defineConfig } from 'drizzle-kit'

// `npm run db:generate` diffs src/backend/db/schema.ts against the previous snapshot and writes
// a new SQL migration. The app bundles those SQL files and applies them when a project opens.
export default defineConfig({
  dialect: 'sqlite',
  schema: './src/backend/db/schema.ts',
  out: './src/backend/db/migrations'
})
