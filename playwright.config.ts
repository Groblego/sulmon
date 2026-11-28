import { defineConfig } from '@playwright/test'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
const baseURL = 'http://localhost:3100'
export default defineConfig({
  testDir: './tests',
  workers: 1,
  timeout: 90000,
  use: { baseURL, launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined } },
  webServer: process.env.SULMON_TEST_REMOTE ? undefined : {
    command: 'npm run start -- --port 3100',
    url: baseURL,
    timeout: 60000,
    env: {
      NODE_OPTIONS: [process.env.NODE_OPTIONS, `--require="${resolve('tests/fixtures/google-forms.cjs')}"`].filter(Boolean).join(' '),
      DEMO_MODE: 'true',
      APP_URL: baseURL,
      DATABASE_URL: '',
      RESEND_API_KEY: '',
      NEXT_PUBLIC_SUPABASE_URL: '',
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: '',
      PGLITE_PATH: process.env.SULMON_TEST_DB || mkdtempSync(join(tmpdir(), 'sulmon-e2e-')),
      SEED_DEMO: 'true'
    }
  }
})
