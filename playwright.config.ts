import { defineConfig } from '@playwright/test'

// End-to-end tests drive the real Electron app (see tests/e2e). Build first: `npm run test:e2e`.
export default defineConfig({
  testDir: './tests/e2e',
  timeout: 120_000,
  workers: 1,
  reporter: 'list',
  use: {
    trace: 'retain-on-failure'
  }
})
