import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  workers: 4,
  // The longer journeys need more than the default 30 seconds on a busy computer.
  timeout: 90_000,
  forbidOnly: Boolean(process.env.CI),
  reporter: [['list']],
  // Pages can take longer than the default 5 seconds to open on a busy computer.
  expect: { timeout: 10_000 },
  use: {
    baseURL: 'http://localhost:4173',
    // Uses the installed Google Chrome, so no browser download is needed.
    channel: 'chrome',
    timezoneId: 'America/New_York', // Proves that dates do not follow the device.
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chrome', use: { ...devices['Desktop Chrome'], channel: 'chrome' } }],
  webServer: {
    command: 'npm run build:demo && npm run preview:demo',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
  },
})
