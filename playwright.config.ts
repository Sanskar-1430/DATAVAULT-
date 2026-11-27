import { defineConfig } from '@playwright/test'

const port = process.env.DATAVAULT_TEST_PORT || '4180'
const baseURL = 'http://127.0.0.1:' + port

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  workers: 2,
  use: {
    baseURL,
    channel: process.env.DATAVAULT_CHROMIUM_CHANNEL || undefined,
  },
  webServer: {
    command: 'node server.mjs',
    url: baseURL + '/healthz',
    env: { PORT: port, HOST: '127.0.0.1' },
    reuseExistingServer: false,
  },
})
